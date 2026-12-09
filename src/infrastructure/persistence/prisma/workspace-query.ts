import { prisma } from './client.ts';
import { include, snapshot } from './schedule-commands.ts';
import { evaluate, parseAcademicCalendar, searchFold, type LessonData } from '../../../domain/scheduling/engine.ts';
import type { Prisma } from '@prisma/client';
import { PAGE_SIZE, type Mode, type Query, type ScheduleComparisonView } from '../../../application/contracts/workspace.ts';

const cache = new Map<string, Promise<ReturnType<typeof evaluate>>>();

export async function audit(id: string, rules: Awaited<ReturnType<typeof prisma.rule.findMany>>) {
    const config = await prisma.schedule.findUnique({ where: { id }, select: { calendarJson: true } });
    const key = id + JSON.stringify(rules) + (config?.calendarJson ?? '');
    let result = cache.get(key);
    if (!result) {
        result = snapshot(id).then(ls => evaluate(ls, rules, parseAcademicCalendar(config?.calendarJson)));
        cache.set(key, result);
        if (cache.size > 4)
            cache.delete(cache.keys().next().value!);
        result.catch(() => cache.delete(key));
    }
    return result;
}

export async function compareSchedules(leftId?: string, rightId?: string): Promise<ScheduleComparisonView> {
    const schedules = await prisma.schedule.findMany({
        where: { lessons: { some: {} } },
        select: { id: true, name: true, isMain: true, parentId: true },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }]
    });

    const requestedLeft = leftId ? schedules.find(s => s.id === leftId) : undefined;
    const requestedRight = rightId ? schedules.find(s => s.id === rightId) : undefined;

    if (leftId && !requestedLeft) {
        return { schedules, left: null, right: null, error: 'O horário A já não existe. Escolhe outra versão.' };
    }
    if (rightId && !requestedRight) {
        return { schedules, left: null, right: null, error: 'O horário B já não existe. Escolhe outra versão.' };
    }

    const left = requestedLeft
        ?? schedules.find(s => s.id !== requestedRight?.id)
        ?? schedules[0];
    const right = requestedRight
        ?? schedules.find(s => s.id !== left?.id);

    if (!left || !right) {
        return { schedules, left: null, right: null };
    }
    if (left.id === right.id) {
        return { schedules, left: null, right: null, error: 'Seleciona duas versões diferentes para comparar.' };
    }

    try {
        const rules = await prisma.rule.findMany({
            where: { code: { notIn: ['PROFESSOR_OVERLAP', 'OVERLAP_PROFESSOR'] } },
            orderBy: { code: 'asc' }
        });
        const [leftEvaluation, rightEvaluation] = await Promise.all([
            audit(left.id, rules),
            audit(right.id, rules)
        ]);

        return {
            schedules,
            left: { id: left.id, name: left.name, parentId: left.parentId, evaluation: leftEvaluation },
            right: { id: right.id, name: right.name, parentId: right.parentId, evaluation: rightEvaluation }
        };
    } catch (error) {
        console.error('Falha ao comparar horários:', error);
        return {
            schedules,
            left: null,
            right: null,
            error: 'Não foi possível calcular os indicadores dos dois horários. Verifica se ambos têm dados e calendário académico válido.'
        };
    }
}
export async function view(mode: Mode, query: Query) {
    const schedules = await prisma.schedule.findMany({
        where: { lessons: { some: {} } },
        select: { id: true, name: true, isMain: true, parentId: true },
        orderBy: { createdAt: 'asc' }
    });
    const current = schedules.find(s => s.id === query.schedule) ?? schedules[0];
    const sid = current?.id ?? '';
    const calendarRecord = current ? await prisma.schedule.findUnique({ where: { id: sid }, select: { calendarJson: true } }) : null;
    const schedule = current ? { ...current, calendarJson: calendarRecord?.calendarJson ?? null } : undefined;
    const list = ['horarios', 'alocacao', 'mudancas'].includes(mode);
    const where: Prisma.LessonWhereInput = { scheduleId: sid };
    const q = query.q?.trim().slice(0, 160);
    if (q)
        where.searchText = { contains: searchFold(q) };
    if (query.day && /^\\d{4}-\\d{2}-\\d{2}$/.test(query.day)) {
        const d = new Date(query.day + 'T00:00:00Z');
        if (Number.isFinite(+d))
            where.startTime = { gte: d, lt: new Date(+d + 86400000) };
    }

    const showList = list;
    const [count, total, rules, rooms, selected, roomCount, range] = await Promise.all([
        showList ? prisma.lesson.count({ where }) : 0,
        mode === 'home' ? prisma.lesson.count({ where: { scheduleId: sid } }) : 0,
        mode === 'horarios'
            ? prisma.rule.findMany({ where: { code: { notIn: ['PROFESSOR_OVERLAP', 'OVERLAP_PROFESSOR'] } }, orderBy: { code: 'asc' } })
            : [],
        mode === 'alocacao' && query.lesson ? prisma.room.findMany({ include: { features: true } }) : [],
        query.lesson && showList ? prisma.lesson.findFirst({ where: { id: query.lesson, scheduleId: sid }, include }) : null,
        mode === 'home' ? prisma.room.count() : 0,
        mode === 'importar' && schedule && !schedule.calendarJson
            ? prisma.lesson.aggregate({ where: { scheduleId: sid }, _min: { startTime: true }, _max: { startTime: true } })
            : null
    ]);
    const page = Math.max(1, Math.min(Math.ceil(count / PAGE_SIZE) || 1, Math.floor(Number(query.page) || 1)));
    const lessons = showList ? await prisma.lesson.findMany({
        where,
        include,
        orderBy: [{ startTime: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE
    }) : [];

    let neighbors: LessonData[] = [];
    if (selected && mode === 'alocacao') {
        const dayStart = new Date(selected.startTime.toISOString().slice(0, 10) + 'T00:00:00Z');
        neighbors = await prisma.lesson.findMany({
            where: {
                scheduleId: sid,
                roomId: { not: null },
                startTime: { gte: dayStart, lt: selected.endTime },
                endTime: { gt: selected.startTime }
            }, include
        });
    }

    const evaluation = mode === 'horarios' && query.audit === '1' && schedule
        ? await audit(sid, rules)
        : null;

    return {
        calendar: parseAcademicCalendar(schedule?.calendarJson),
        schedule,
        schedules,
        sid,
        count,
        total,
        page,
        lessons,
        rules,
        rooms,
        selected,
        history: null,
        roomCount,
        neighbors,
        evaluation,
        range
    };
}
