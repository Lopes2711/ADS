import { redirect } from 'next/navigation';
import { prisma } from './prisma';
import { include, snapshot } from './project';
import { evaluate, parseAcademicCalendar, searchFold, type LessonData } from './domain';
import type { Prisma } from '@prisma/client';
export const PAGE_SIZE = 10;
export type Query = {
    schedule?: string;
    q?: string;
    day?: string;
    page?: string;
    lesson?: string;
    error?: string;
    new?: string;
    impact?: string;
    audit?: string;
    roomPage?: string;
    unresolved?: string;
};
export type Mode = 'home' | 'horarios' | 'regras' | 'alocacao' | 'mudancas' | 'importar';
const cache = new Map<string, Promise<ReturnType<typeof evaluate>>>();
export async function audit(id: string, rules: Awaited<ReturnType<typeof prisma.rule.findMany>>) {
    const config = await prisma.schedule.findUnique({ where: { id }, select: { calendarJson: true } });
    const key = id + JSON.stringify(rules) + (config?.calendarJson ?? '');
    let result = cache.get(key);
    if (!result) {
        result = snapshot(id).then(ls => evaluate(ls, rules, parseAcademicCalendar(config?.calendarJson)));
        cache.set(key, result);
        if (cache.size > 3)
            cache.delete(cache.keys().next().value!);
        result.catch(() => cache.delete(key));
    }
    return result;
}
export async function view(mode: Mode, query: Query) {
    const schedules = await prisma.schedule.findMany({
        where: { lessons: { some: {} } },
        select: { id: true, name: true, isMain: true, parentId: true },
        orderBy: { createdAt: 'asc' }
    });
    // A fresh installation starts with the import form, not a fictional schedule.
    if (schedules.length === 0 && mode !== 'importar')
        redirect('/importar');
    const current = schedules.find(s => s.id === query.schedule) ?? schedules[0];
    const sid = current?.id ?? '';
    const calendarRecord = current ? await prisma.schedule.findUnique({ where: { id: sid }, select: { calendarJson: true } }) : null;
    const schedule = current ? { ...current, calendarJson: calendarRecord?.calendarJson ?? null } : undefined;
    const list = ['horarios', 'alocacao', 'mudancas'].includes(mode);
    const where: Prisma.LessonWhereInput = { scheduleId: sid };
    const q = query.q?.trim().slice(0, 160);
    if (q)
        where.searchText = { contains: searchFold(q) };
    if (query.day && /^\d{4}-\d{2}-\d{2}$/.test(query.day)) {
        const d = new Date(query.day + 'T00:00:00Z');
        if (Number.isFinite(+d))
            where.startTime = { gte: d, lt: new Date(+d + 86400000) };
    }
    const showList = list && !(mode === 'horarios' && query.new === '1');
    const showUnresolved = mode === 'horarios' && showList && query.unresolved === '1';
    if (showUnresolved)
        where.generationUnresolved = true;
    const [count, total, rules, rooms, selected, history, roomCount, range] = await Promise.all([
        showList ? prisma.lesson.count({ where }) : 0,
        mode === 'home' ? prisma.lesson.count({ where: { scheduleId: sid } }) : 0,
        mode === 'regras' ? prisma.rule.findMany({ where: { code: { notIn: ['PROFESSOR_OVERLAP', 'OVERLAP_PROFESSOR'] } }, orderBy: { code: 'asc' } }) : [],
        mode === 'alocacao' && query.lesson ? prisma.room.findMany({ include: { features: true } }) : [],
        query.lesson && showList ? prisma.lesson.findFirst({ where: { id: query.lesson, scheduleId: sid }, include }) : null,
        query.impact === '1' && ['mudancas', 'horarios'].includes(mode) ? prisma.scheduleChange.findFirst({ where: { scheduleId: sid }, orderBy: { createdAt: 'desc' }, select: { id: true, kind: true, detail: true, beforeJson: true, afterJson: true } }) : null,
        mode === 'home' ? prisma.room.count() : 0,
        mode === 'importar' && schedule && !schedule.calendarJson ? prisma.lesson.aggregate({ where: { scheduleId: sid }, _min: { startTime: true }, _max: { startTime: true } }) : null
    ]);
    const page = Math.max(1, Math.min(Math.ceil(count / PAGE_SIZE) || 1, Math.floor(Number(query.page) || 1)));
    const lessons = showList ? await prisma.lesson.findMany({
        where,
        include,
        orderBy: [{ startTime: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE
    }) : [];
    // Only overlapping lessons with assigned rooms are needed to suggest a room.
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
    const evaluation = mode === 'regras' && schedule && query.audit === '1' ? await audit(sid, rules) : null;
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
        history,
        roomCount,
        neighbors,
        evaluation,
        range
    };
}
