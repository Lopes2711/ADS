import { prisma } from './client.ts';
import { assertCalendar, evaluate, suggestions, splitOccurrence, moveOccurrence, generateAcademicSchedule, partitionGroups, parseAcademicCalendar, assertAcademic, lessonSearchText, obsoleteRule, type AcademicCalendar, type LessonData } from '../../../domain/scheduling/engine.ts';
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
        const generationMode = kind === 'Geração';
        const affectedDays = new Set<string>();
        let original: LessonData[];
        let chosen: LessonData | undefined;

        if (generationMode) {
            original = await snapshot(scheduleId, t);
            chosen = original[0];
        }
        else {
            chosen = await t.lesson.findFirst({
                where: { id: lessonId, scheduleId },
                include
            }) ?? undefined;
            if (!chosen)
                throw Error('Aula não pertence ao cenário');

            affectedDays.add(chosen.startTime.toISOString().slice(0, 10));
            if (kind === 'Horário' && /^\\d{4}-\\d{2}-\\d{2}$/.test(value))
                affectedDays.add(value);
            if (kind === 'Desdobramento') {
                const options = JSON.parse(extra) as { day: string; same: boolean };
                if (!options.same && /^\\d{4}-\\d{2}-\\d{2}$/.test(options.day))
                    affectedDays.add(options.day);
            }
            if (kind === 'Docente') {
                const shiftOccurrences = await t.lesson.findMany({
                    where: { scheduleId, shiftId: chosen.shiftId },
                    select: { startTime: true }
                });
                for (const occurrence of shiftOccurrences)
                    affectedDays.add(occurrence.startTime.toISOString().slice(0, 10));
            }

            const dayRanges = [...affectedDays].map(day => {
                const start = new Date(day + 'T00:00:00.000Z');
                return { startTime: { gte: start, lt: new Date(+start + 86400000) } };
            });
            original = await t.lesson.findMany({
                where: { scheduleId, OR: dayRanges },
                include
            });
            if (!original.some(lesson => lesson.id === chosen!.id))
                original.unshift(chosen);
        }

        if (!chosen)
            throw Error('O horário não contém aulas');
        const rules = (await t.rule.findMany()).filter(r => !obsoleteRule(r.code));
        // Ad-hoc simulations only need the old and new dates. All timetable rules
        // evaluated here are local to a date; a full-schedule audit is reserved
        // for full schedule generation.
        const before = evaluate(original, rules, calendar);
        const sourceYear = Number(calendar.start1.slice(0, 4));
        if (kind === 'Geração' && !name?.trim())
            throw Error('Indique um nome para o horário');
        const scenario = await t.schedule.create({ data: { name: kind === 'Geração' ? `${name?.trim().slice(0, 100) || 'Horário'} · ${Number(value)}/${Number(value) + 1}` : `${base.name.slice(0, 80)} · ${kind} · ${new Date().toISOString().slice(0, 19)} · ${sourceYear}/${sourceYear + 1}`, parentId: base.id, calendarJson: JSON.stringify(nextCalendar) } });
        const makeCopy = (lesson: LessonData): Prisma.LessonCreateManyInput => ({
            id: randomUUID(),
            sourceKey: lesson.sourceKey ?? lesson.id,
            scheduleId: scenario.id,
            date: lesson.date instanceof Date ? lesson.date : typeof lesson.date === 'string' ? new Date(lesson.date) : new Date(lesson.startTime.getTime()),
            startTime: lesson.startTime,
            endTime: lesson.endTime,
            shiftId: lesson.shiftId,
            roomId: lesson.roomId,
            enrolled: lesson.enrolled,
            requirement: lesson.requirement,
            groups: lesson.groups,
            sourceRoom: lesson.sourceRoom,
            degreeSource: lesson.degreeSource,
            teacherName: lesson.teacherName ?? null,
            firstSemester: lesson.firstSemester,
            searchText: lessonSearchText(lesson),
            generationUnresolved: false
        });
        // Do not materialize 26k duplicate objects for a one-lesson edit.
        // SQLite copies all unaffected rows directly; JavaScript only writes edits.
        const copies: Prisma.LessonCreateManyInput[] = generationMode ? original.map(makeCopy) : [];
        const copy = makeCopy(chosen);
        const additionalCopies: Prisma.LessonCreateManyInput[] = [];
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
        else if (kind === 'Docente') {
            assertCalendar(chosen.startTime, chosen.endTime);
            assertAcademic(chosen, calendar);
            const teacherName = value.trim();
            if (!teacherName || teacherName.length > 120)
                throw Error('Indique o nome do docente (até 120 caracteres).');
            copy.teacherName = teacherName;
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
            additionalCopies.push(second);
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
            await t.$executeRaw`INSERT INTO "Lesson" ("id","date","startTime","endTime","scheduleId","shiftId","roomId","sourceKey","sourceRoom","enrolled","requirement","groups","degreeSource","teacherName","firstSemester","searchText","generationUnresolved") SELECT lower(hex(randomblob(16))),"date","startTime","endTime",${scenario.id},"shiftId","roomId",COALESCE("sourceKey","id"),"sourceRoom","enrolled","requirement","groups","degreeSource","teacherName","firstSemester","searchText","generationUnresolved" FROM "Lesson" WHERE "scheduleId"=${base.id} AND "id"<>${chosen.id}`;
            const edited = [copy, ...additionalCopies];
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
            if (kind === 'Docente') {
                await t.lesson.updateMany({
                    where: { scheduleId: scenario.id, shiftId: chosen.shiftId },
                    data: { teacherName: value.trim() }
                });
                const teacherLessons = await t.lesson.findMany({
                    where: { scheduleId: scenario.id, shiftId: chosen.shiftId },
                    include
                });
                for (const lesson of teacherLessons) {
                    await t.lesson.update({
                        where: { id: lesson.id },
                        data: { searchText: lessonSearchText(lesson) }
                    });
                }
            }
        }
        // Re-read only the affected dates for an ad-hoc simulation. The unchanged
        // rows were copied in SQLite and do not need to be hydrated into Node.js.
        const dayRanges = [...affectedDays].map(day => {
            const start = new Date(day + 'T00:00:00.000Z');
            return { startTime: { gte: start, lt: new Date(+start + 86400000) } };
        });
        const newer = generationMode
            ? await snapshot(scenario.id, t)
            : await t.lesson.findMany({
                where: { scheduleId: scenario.id, OR: dayRanges },
                include
            });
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
                detail: JSON.stringify({ lesson: chosen.sourceKey ?? chosen.id, value, extra, generation, findingsMode: 'delta', analysisScope: generationMode ? 'horario-completo' : 'datas-afetadas', affectedDays: [...affectedDays] }),
                beforeJson: JSON.stringify({ ...prev, findings: resolved }),
                afterJson: JSON.stringify({ ...next, findings: introduced }),
                policyJson: JSON.stringify(rules)
            }
        });
        return scenario.id;
    }, { timeout: 180000 });
}
