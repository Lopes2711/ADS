import { prisma } from './prisma';
import { assertCalendar, evaluate, suggestions, splitOccurrence, moveOccurrence, generateAcademicSchedule, partitionGroups, parseAcademicCalendar, assertAcademic, lessonSearchText, obsoleteRule, type AcademicCalendar, type LessonData } from './domain';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
export const include = { shift: { include: { course: true } }, room: { include: { features: true } } } as const;
// Avoid hydrating thousands of repeated relation objects through Prisma includes.
export async function snapshot(id: string, t: Prisma.TransactionClient = prisma) {
    const lessons = await t.lesson.findMany({ where: { scheduleId: id } });
    const [shifts, rooms] = await Promise.all([t.shift.findMany({ where: { lessons: { some: { scheduleId: id } } }, include: { course: true } }), t.room.findMany({ where: { lessons: { some: { scheduleId: id } } }, include: { features: true } })]);
    const sm = new Map(shifts.map(x => [x.id, x])), rm = new Map(rooms.map(x => [x.id, x]));
    return lessons.map(l => ({ ...l, shift: sm.get(l.shiftId)!, room: l.roomId ? rm.get(l.roomId) ?? null : null }));
}
export async function change(scheduleId: string, lessonId: string, kind: string, value: string, extra: string, name?: string, targetCalendar?: AcademicCalendar) {
    return prisma.$transaction(async (t) => {
        const base = await t.schedule.findUniqueOrThrow({ where: { id: scheduleId } });
        const calendar = parseAcademicCalendar(base.calendarJson);
        if (!calendar)
            throw Error('Defina o calendário do horário de referência na página Dados.');
        if (kind === 'Geração' && !targetCalendar)
            throw Error('Defina o calendário do novo horário.');
        const nextCalendar = targetCalendar ?? calendar;
        const original = await snapshot(scheduleId, t);
        const chosen = kind === 'Geração' ? original[0] : original.find(l => l.id === lessonId);
        if (!chosen)
            throw Error('Aula não pertence ao cenário');
        const rules = (await t.rule.findMany()).filter(r => !obsoleteRule(r.code));
        const before = evaluate(original, rules, calendar);
        const sourceYear = Number(calendar.start1.slice(0, 4));
        if (kind === 'Geração' && !name?.trim())
            throw Error('Indique um nome para o horário');
        const scenario = await t.schedule.create({ data: { name: kind === 'Geração' ? `${name?.trim().slice(0, 100) || 'Horário'} · ${Number(value)}/${Number(value) + 1}` : `${base.name.slice(0, 80)} · ${kind} · ${new Date().toISOString().slice(0, 19)} · ${sourceYear}/${sourceYear + 1}`, parentId: base.id, calendarJson: JSON.stringify(nextCalendar) } });
        const copies: Prisma.LessonCreateManyInput[] = original.map(l => ({
            id: randomUUID(),
            sourceKey: l.sourceKey ?? l.id,
            scheduleId: scenario.id,
            date: l.date,
            startTime: l.startTime,
            endTime: l.endTime,
            shiftId: l.shiftId,
            roomId: l.roomId,
            enrolled: l.enrolled,
            requirement: l.requirement,
            groups: l.groups,
            sourceRoom: l.sourceRoom,
            degreeSource: l.degreeSource,
            firstSemester: l.firstSemester,
            searchText: l.searchText,
            generationUnresolved: l.generationUnresolved
        }));
        const index = original.findIndex(l => l.id === lessonId);
        const copy = copies[index];
        let generation: {
            total: number;
            unresolved: number;
            changed: number;
            unresolvedKeys: string[];
        } | undefined;
        if (kind === 'Geração') {
            if (!['time', 'rooms'].includes(extra))
                throw Error('Modo inválido');
            const rooms = await t.room.findMany({ include: { features: true } });
            const plan = generateAcademicSchedule(original, rooms, rules, calendar, nextCalendar, extra === 'time');
            const unresolved = new Set(plan.unresolved);
            generation = {
                total: plan.total,
                unresolved: unresolved.size,
                changed: plan.changes.size,
                unresolvedKeys: original.filter(l => unresolved.has(l.id)).map(l => l.sourceKey ?? l.id)
            };
            plan.lessons.forEach((a, i) => Object.assign(copies[i], {
                startTime: a.startTime,
                endTime: a.endTime,
                date: new Date(a.startTime.toISOString().slice(0, 10) + 'T00:00:00Z'),
                roomId: a.roomId,
                sourceRoom: a.sourceRoom,
                firstSemester: a.firstSemester,
                searchText: lessonSearchText(a),
                generationUnresolved: unresolved.has(a.id)
            }));
        }
        else if (kind === 'Sala') {
            assertCalendar(chosen.startTime, chosen.endTime);
            assertAcademic(chosen, calendar);
            const rooms = await t.room.findMany({ include: { features: true } });
            if (!suggestions(chosen, rooms, original, calendar).some(r => r.id === value))
                throw Error('Sala não elegível');
            copy.roomId = value;
            copy.sourceRoom = null;
        }
        else if (kind === 'Inscritos') {
            assertCalendar(chosen.startTime, chosen.endTime);
            assertAcademic(chosen, calendar);
            const n = Number(value);
            if (!Number.isInteger(n) || n < 0 || n > 10000)
                throw Error('Número de inscritos inválido');
            copy.enrolled = n;
        }
        else if (kind === 'Horário') {
            const target = moveOccurrence(chosen, value, extra);
            assertAcademic({ ...chosen, ...target }, calendar);
            Object.assign(copy, target, { date: new Date(value + 'T00:00:00Z') });
        }
        else if (kind === 'Desdobramento') {
            const options = JSON.parse(extra) as {
                day: string;
                time: string;
                same: boolean;
            };
            const plan = splitOccurrence(chosen, Number(value), options.day, options.time, options.same === true);
            assertAcademic(chosen, calendar);
            assertAcademic({ ...chosen, startTime: plan.startTime, endTime: plan.endTime }, calendar);
            const token = randomUUID();
            const [a, b] = await Promise.all(['A', 'B'].map(s => t.shift.create({
                data: {
                    name: chosen.shift.name + '-' + s,
                    courseId: chosen.shift.courseId,
                    parentShiftId: chosen.shiftId,
                    enrolledStudents: s === 'A' ? plan.first : plan.second,
                    roomTypeReq: chosen.shift.roomTypeReq,
                    type: chosen.shift.type
                }
            })));
            copy.shiftId = a.id;
            copy.enrolled = plan.first;
            copy.groups = partitionGroups(chosen.groups, token, 'a');
            const second: Prisma.LessonCreateManyInput = {
                ...copy,
                id: randomUUID(),
                sourceKey: randomUUID(),
                shiftId: b.id,
                enrolled: plan.second,
                groups: partitionGroups(chosen.groups, token, 'b'),
                date: new Date(plan.startTime.toISOString().slice(0, 10) + 'T00:00:00Z'),
                startTime: plan.startTime,
                endTime: plan.endTime,
                roomId: null,
                sourceRoom: null
            };
            const catalog = await t.room.findMany({ include: { features: true } });
            const firstLesson = {
                ...chosen,
                enrolled: plan.first,
                groups: copy.groups ?? null,
                shiftId: a.id,
                shift: { ...chosen.shift, parentShiftId: chosen.shiftId }
            };
            const secondLesson = {
                ...chosen,
                id: second.id!,
                shiftId: b.id,
                shift: { ...chosen.shift, parentShiftId: chosen.shiftId },
                enrolled: plan.second,
                groups: second.groups ?? null,
                startTime: plan.startTime,
                endTime: plan.endTime,
                roomId: null,
                room: null,
                sourceRoom: null
            };
            const room = suggestions(secondLesson, catalog, [...original.filter(l => l.id !== chosen.id), firstLesson], calendar)[0];
            second.roomId = room?.id ?? null;
            copies.push(second);
        }
        else
            throw Error('Operação desconhecida');
        if (kind === 'Geração') {
            for (let i = 0; i < copies.length; i += 500)
                await t.lesson.createMany({ data: copies.slice(i, i + 500) });
        }
        else {
            // Copy unchanged rows entirely inside SQLite. No per-row JS/ORM insertion for ad-hoc changes.
            // Stable sourceKey is used in the audit; new row IDs are deliberately distinct per version.
            await t.$executeRaw`INSERT INTO "Lesson" ("id","date","startTime","endTime","scheduleId","shiftId","roomId","sourceKey","sourceRoom","enrolled","requirement","groups","degreeSource","firstSemester","searchText","generationUnresolved") SELECT lower(hex(randomblob(16))),"date","startTime","endTime",${scenario.id},"shiftId","roomId",COALESCE("sourceKey","id"),"sourceRoom","enrolled","requirement","groups","degreeSource","firstSemester","searchText","generationUnresolved" FROM "Lesson" WHERE "scheduleId"=${base.id} AND "id"<>${chosen.id}`;
            const edited = [copy, ...copies.slice(original.length)];
            for (const row of edited) {
                const shift = await t.shift.findUniqueOrThrow({ where: { id: row.shiftId }, include: { course: true } });
                const room = row.roomId ? await t.room.findUnique({ where: { id: row.roomId }, include: { features: true } }) : null;
                row.searchText = lessonSearchText({
                    ...chosen,
                    ...row,
                    id: row.id!,
                    startTime: row.startTime instanceof Date ? row.startTime : new Date(row.startTime),
                    endTime: row.endTime instanceof Date ? row.endTime : new Date(row.endTime),
                    shift,
                    room,
                    roomId: row.roomId ?? null
                });
            }
            await t.lesson.createMany({ data: edited });
        }
        // Evaluate the saved rows (including the actual IDs generated by SQLite).
        const newer = await snapshot(scenario.id, t);
        const after = evaluate(newer, rules, nextCalendar);
        const summary = (r: ReturnType<typeof evaluate>, ls: LessonData[]) => {
            const keys = new Map(ls.map(l => [l.id, l.sourceKey ?? l.id]));
            return { ...r, findings: r.findings.map(f => ({ ...f, lessonId: keys.get(f.lessonId) ?? f.lessonId, relatedLessonId: f.relatedLessonId ? keys.get(f.relatedLessonId) : undefined })) };
        };
        const prev = summary(before, original), next = summary(after, newer);
        const key = (f: typeof prev.findings[number]) => [f.code, ...[f.lessonId, f.relatedLessonId ?? ''].sort()].join('|');
        const oldKeys = new Set(prev.findings.map(key)), newKeys = new Set(next.findings.map(key));
        // Keep metrics plus the specific incidences resolved/introduced; full audit is available on either version.
        const resolved = prev.findings.filter(f => !newKeys.has(key(f))), introduced = next.findings.filter(f => !oldKeys.has(key(f)));
        await t.scheduleChange.create({
            data: {
                scheduleId: scenario.id,
                kind,
                detail: JSON.stringify({ lesson: chosen.sourceKey ?? chosen.id, value, extra, generation, findingsMode: 'delta' }),
                beforeJson: JSON.stringify({ ...prev, findings: resolved }),
                afterJson: JSON.stringify({ ...next, findings: introduced }),
                policyJson: JSON.stringify(rules)
            }
        });
        return scenario.id;
    }, { timeout: 180000 });
}
