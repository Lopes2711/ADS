import { classifySemesters, validateAcademicCalendar, validateBreakTargets, lessonSearchText } from '../../../domain/scheduling/engine.ts';
const rules = [['MAX_3H_CONSECUTIVAS', 'Duração consecutiva da UC', 'ERRO'], ['SHIFT_OVERLAP', 'Conflito de turnos', 'ERRO'], ['GROUP_OVERLAP', 'Conflito de turmas', 'ERRO'], ['ROOM_OVERLAP', 'Conflito de salas', 'ERRO'], ['ROOM_CAPACITY', 'Capacidade', 'ERRO'], ['ROOM_TYPE', 'Características da sala', 'ERRO'], ['MISSING_ROOM', 'Sala não atribuída', 'AVISO'], ['INVALID_INTERVAL', 'Intervalo inválido', 'ERRO'], ['TEACHER_OVERLAP', 'Conflito de docentes', 'ERRO']];
export async function importPrepared(p, data, rawCalendar) {
    const calendar = validateAcademicCalendar(rawCalendar);
    const courses = new Map(data.courses.map(c => [c.id, c]));
    const shifts = new Map(data.shifts.map(s => [s.id, { ...s, roomTypeReq: s.roomTypeReq ?? null, course: courses.get(s.courseId) }]));
    const rooms = new Map(data.rooms.map(r => [r.id, { ...r, features: r.featureNames.map(name => ({ name })) }]));
    const lessons = classifySemesters(data.lessons.map(l => ({
        ...l,
        startTime: new Date(l.startTime),
        endTime: new Date(l.endTime),
        shift: shifts.get(l.shiftId),
        room: rooms.get(l.roomId) ?? null
    })), calendar, true);
    validateBreakTargets(calendar, lessons);
    const rows = lessons.map(({ shift, room, ...l }) => ({ ...l, date: new Date(l.date), searchText: lessonSearchText({ ...l, shift, room }) }));
    return p.$transaction(async (t) => {
        if (await t.lesson.count())
            throw Error('A base já contém horários com aulas. Use a página Dados para definir o calendário existente.');
        // An installation may already contain the catalogue but no schedules.
        // Reuse deterministic IDs without replacing existing catalogue records.
        for (const feature of data.features)
            await t.roomFeature.upsert({ where: { id: feature.id }, update: {}, create: feature });
        for (const { featureNames, ...r } of data.rooms) {
            const features = { connect: featureNames.map(name => ({ name })) };
            await t.room.upsert({ where: { id: r.id }, update: { features }, create: { ...r, features } });
        }
        for (const course of data.courses)
            await t.course.upsert({ where: { id: course.id }, update: {}, create: course });
        for (const shift of data.shifts)
            await t.shift.upsert({ where: { id: shift.id }, update: {}, create: shift });
        const year = Number(calendar.start1.slice(0, 4));
        const schedule = await t.schedule.create({ data: { name: `Horário histórico ${year}/${year + 1}`, isMain: true, calendarJson: JSON.stringify(calendar) } });
        for (let i = 0; i < rows.length; i += 100)
            await t.lesson.createMany({ data: rows.slice(i, i + 100).map(l => ({ ...l, scheduleId: schedule.id })) });
        for (const [code, name, severity] of rules)
            await t.rule.upsert({
                where: { code }, update: {}, create: {
                    code,
                    name,
                    description: name,
                    severity,
                    parameters: code === 'MAX_3H_CONSECUTIVAS' ? '{"maxDurationMinutes":180}' : null
                }
            });
        await t.violation.deleteMany({ where: { ruleCode: { in: ['PROFESSOR_OVERLAP', 'OVERLAP_PROFESSOR'] } } });
        await t.rule.deleteMany({ where: { code: { in: ['PROFESSOR_OVERLAP', 'OVERLAP_PROFESSOR'] } } });
        return { id: schedule.id, count: rows.length };
    }, { timeout: 180000 });
}
