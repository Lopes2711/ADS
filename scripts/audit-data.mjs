import { readFileSync, writeFileSync } from 'node:fs';
import { evaluate } from '../src/domain/scheduling/engine.ts';
const d = JSON.parse(readFileSync(new URL('../data/prepared.json', import.meta.url), 'utf8'));
const courses = new Map(d.courses.map(c => [c.id, c]));
const shifts = new Map(d.shifts.map(s => [s.id, { ...s, roomTypeReq: null, course: courses.get(s.courseId) }]));
const rooms = new Map(d.rooms.map(r => [r.id, { ...r, features: r.featureNames.map(name => ({ name })) }]));
const lessons = d.lessons.map(l => ({
    ...l,
    startTime: new Date(l.startTime),
    endTime: new Date(l.endTime),
    shift: shifts.get(l.shiftId),
    room: rooms.get(l.roomId) ?? null
}));
const codes = ['MAX_3H_CONSECUTIVAS', 'SHIFT_OVERLAP', 'GROUP_OVERLAP', 'ROOM_OVERLAP', 'ROOM_CAPACITY', 'ROOM_TYPE', 'MISSING_ROOM', 'INVALID_INTERVAL'];
const policy = codes.map(code => ({
    code,
    isActive: true,
    severity: code === 'MISSING_ROOM' ? 'AVISO' : 'ERRO',
    parameters: code === 'MAX_3H_CONSECUTIVAS' ? '{"maxDurationMinutes":180}' : null
}));
const e = evaluate(lessons, policy);
const out = { total: e.total, incidences: e.findings.length, metrics: e.metrics };
writeFileSync(new URL('../docs/audit-results.json', import.meta.url), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
