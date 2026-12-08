import { readFileSync } from 'node:fs';
import { classifySemesters, generateAcademicSchedule, calendarIssue, academicIssue, evaluate, teachingIdentity } from '../src/domain/scheduling/engine.ts';
const d = JSON.parse(readFileSync(new URL('../data/prepared.json', import.meta.url), 'utf8'));
const source = JSON.parse(readFileSync(new URL('../tests/source-calendar.example.json', import.meta.url), 'utf8'));
const year = Number(process.argv[2] ?? 2026);
const target = {
    start1: `${year}-09-14`,
    end1: `${year}-12-19`,
    start2: `${year + 1}-02-08`,
    end2: `${year + 1}-06-05`,
    breaks: [{ start: `${year}-11-02`, end: `${year}-11-06`, scope: 'all', target: '' }, { start: `${year}-11-09`, end: `${year}-11-13`, scope: 'course', target: 'ME' }, { start: `${year + 1}-03-22`, end: `${year + 1}-03-29`, scope: 'all', target: '' }]
};
const courses = new Map(d.courses.map(c => [c.id, c]));
const shifts = new Map(d.shifts.map(s => [s.id, { ...s, roomTypeReq: null, course: courses.get(s.courseId) }]));
const rooms = d.rooms.map(r => ({ ...r, features: r.featureNames.map(name => ({ name })) }));
const roomMap = new Map(rooms.map(r => [r.id, r]));
const lessons = classifySemesters(d.lessons.map(l => ({
    ...l,
    startTime: new Date(l.startTime),
    endTime: new Date(l.endTime),
    shift: shifts.get(l.shiftId),
    room: roomMap.get(l.roomId) ?? null
})), source);
const codes = ['MAX_3H_CONSECUTIVAS', 'SHIFT_OVERLAP', 'GROUP_OVERLAP', 'ROOM_OVERLAP', 'ROOM_CAPACITY', 'ROOM_TYPE', 'MISSING_ROOM', 'INVALID_INTERVAL'];
const rules = codes.map(code => ({
    code,
    isActive: true,
    severity: 'ERRO',
    parameters: code === 'MAX_3H_CONSECUTIVAS' ? '{"maxDurationMinutes":180}' : null
}));
const t = performance.now(), p = generateAcademicSchedule(lessons, rooms, rules, source, target, true), ms = Math.round(performance.now() - t);
if (p.lessons.length !== lessons.length || p.lessons.some((l, i) => calendarIssue(l.startTime, l.endTime) || academicIssue(l, target) || teachingIdentity(l, l.firstSemester) !== teachingIdentity(lessons[i], lessons[i].firstSemester) || +l.endTime - +l.startTime !== +lessons[i].endTime - +lessons[i].startTime))
    throw Error('Ocorrência perdida, duração, semestre ou calendário inválido');
const count = (ls, s) => ls.filter(l => l.firstSemester === s).length;
console.log(JSON.stringify({
    source,
    target,
    total: p.total,
    semester1: count(p.lessons, 1),
    semester2: count(p.lessons, 0),
    withProposal: p.changes.size,
    unresolved: p.unresolved.length,
    saturdays: p.lessons.filter(l => l.startTime.getUTCDay() === 6).length,
    calendarViolations: 0,
    elapsedMs: ms,
    metrics: evaluate(p.lessons, rules, target).metrics
}, null, 2));
