export type RoomData = {
    id: string;
    name: string;
    capacity: number;
    type: string;
    features: {
        name: string;
    }[];
};
export type LessonData = {
    id: string;
    sourceKey?: string | null;
    firstSemester?: number | null;
    date?: Date | string;
    degreeSource?: string | null;
    teacherName?: string | null;
    startTime: Date;
    endTime: Date;
    shiftId: string;
    roomId: string | null;
    enrolled?: number | null;
    requirement?: string | null;
    groups?: string | null;
    sourceRoom?: string | null;
    shift: {
        name: string;
        type?: string | null;
        courseId: string;
        parentShiftId?: string | null;
        enrolledStudents: number;
        roomTypeReq: string | null;
        course: {
            name: string;
        };
    };
    room: RoomData | null;
};
export type Policy = {
    code: string;
    isActive: boolean;
    severity: string;
    parameters: string | null;
};
export type Finding = {
    code: string;
    lessonId: string;
    relatedLessonId?: string;
    description: string;
    severity: string;
};
const norm = (s: string) => s.trim().toLocaleLowerCase('pt-PT');
export const searchFold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-PT').trim();
export const lessonSearchText = (l: LessonData) => [l.shift.name, l.shift.course.name, l.room?.name ?? l.sourceRoom, l.groups, l.degreeSource, l.teacherName].map(v => searchFold(v ?? '')).join(' | ');
export const obsoleteRule = (code: string) => ['PROFESSOR_OVERLAP', 'OVERLAP_PROFESSOR'].includes(code);
export const need = (l: LessonData) => l.requirement ?? l.shift.roomTypeReq;
export const enrolled = (l: LessonData) => l.enrolled ?? l.shift.enrolledStudents;
export const noRoom = (l: LessonData) => norm(need(l) ?? '') === 'não necessita de sala';
export const overlap = (a: LessonData, b: LessonData) => a.startTime < b.endTime && b.startTime < a.endTime;
export function compatible(l: LessonData, r: RoomData) {
    const req = norm(need(l) ?? '');
    if (!req)
        return false;
    const f = r.features.map(x => norm(x.name));
    if (req === 'sala/anfiteatro aulas')
        return f.includes('sala de aulas normal') || f.includes('anfiteatro aulas');
    return f.includes(req) || norm(r.type) === req;
}
export function suggestions(l: LessonData, rooms: RoomData[], lessons: LessonData[], academic?: AcademicCalendar | null) {
    if (noRoom(l) || !need(l) || calendarIssue(l.startTime, l.endTime) || (academic && academicIssue(l, academic)))
        return [];
    const busy = new Set(lessons.filter(x => x.id !== l.id && overlap(l, x)).map(x => x.roomId));
    return rooms.filter(r => r.capacity >= enrolled(l) && compatible(l, r) && !busy.has(r.id)).sort((a, b) => a.capacity - b.capacity || a.name.localeCompare(b.name));
}
const groupCache = new WeakMap<LessonData, string[]>();
const groups = (l: LessonData) => {
    let g = groupCache.get(l);
    if (!g) {
        g = (l.groups ?? '').split(',').map(norm).filter(Boolean);
        groupCache.set(l, g);
    }
    return g;
};
// Unknown allocations from separate splits are conservatively considered overlapping.
const groupMatch = (a: string, b: string) => {
    if (a === b)
        return true;
    if (!a.includes('~ads:') && !b.includes('~ads:'))
        return false;
    const [base, ...left] = a.split('~ads:'), [other, ...right] = b.split('~ads:');
    if (base !== other)
        return false;
    for (let i = 0; i < Math.min(left.length, right.length); i++) {
        if (left[i] === right[i])
            continue;
        return left[i].split(':')[0] !== right[i].split(':')[0];
    }
    return true;
};
const shareShift = (a: LessonData, b: LessonData) => a.shiftId === b.shiftId || a.shift.parentShiftId === b.shiftId || b.shift.parentShiftId === a.shiftId;
const shareGroup = (a: LessonData, b: LessonData) => groups(a).some(g => groups(b).some(h => groupMatch(g, h)));
export function partitionGroups(value: string | null | undefined, token: string, side: 'a' | 'b') {
    return value?.split(',').map(g => g.trim()).filter(Boolean).map(g => g + '~ads:' + token + ':' + side).join(', ') || null;
}
// Calendar dates are civil Lisbon dates encoded as UTC, consistently with the CSV importer.
const holidaysByYear = new Map<number, Map<string, string>>();
export function nationalAndLisbonHolidays(year: number) {
    let result = holidaysByYear.get(year);
    if (result)
        return result;
    result = new Map<string, string>();
    for (const [date, name] of [['01-01', 'Ano Novo'], ['04-25', '25 de Abril'], ['05-01', 'Dia do Trabalhador'], ['06-10', 'Dia de Portugal'], ['06-13', 'Santo António (Lisboa)'], ['08-15', 'Assunção de Nossa Senhora'], ['10-05', 'Implantação da República'], ['11-01', 'Todos os Santos'], ['12-01', 'Restauração da Independência'], ['12-08', 'Imaculada Conceição'], ['12-25', 'Natal']])
        result.set(`${year}-${date}`, name);
    // Gregorian Easter (Meeus/Jones/Butcher); movable holidays relative to Easter Sunday.
    const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), month = Math.floor((h + l - 7 * m + 114) / 31), day = (h + l - 7 * m + 114) % 31 + 1;
    const easter = Date.UTC(year, month - 1, day);
    for (const [offset, name] of [[-2, 'Sexta-feira Santa'], [0, 'Páscoa'], [60, 'Corpo de Deus']] as const)
        result.set(new Date(easter + offset * 86400000).toISOString().slice(0, 10), name);
    holidaysByYear.set(year, result);
    return result;
}
export function calendarIssue(start: Date, end: Date): string | null {
    if (!Number.isFinite(+start) || !Number.isFinite(+end) || end <= start)
        return 'Intervalo inválido';
    const day = start.toISOString().slice(0, 10), holiday = nationalAndLisbonHolidays(start.getUTCFullYear()).get(day);
    if (holiday)
        return 'Feriado: ' + holiday;
    if (start.getUTCDay() === 0)
        return 'Domingo: faculdade encerrada';
    if (end.toISOString().slice(0, 10) !== day)
        return 'A aula deve terminar no mesmo dia';
    const midnight = +new Date(day + 'T00:00:00Z');
    if (start.getUTCDay() === 6 && +end > midnight + 18.5 * 3600000)
        return 'Ao sábado, a aula deve terminar até às 18:30';
    return null;
}
export function assertCalendar(start: Date, end: Date) {
    const issue = calendarIssue(start, end);
    if (issue)
        throw Error(issue);
}
export function moveOccurrence(l: LessonData, day: string, time: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{2}:(00|30)$/.test(time))
        throw Error('Escolha uma data e um bloco de 30 minutos');
    const start = new Date(day + 'T' + time + ':00Z'), duration = +l.endTime - +l.startTime;
    if (!Number.isFinite(+start) || start.toISOString().slice(0, 16) !== day + 'T' + time || duration <= 0)
        throw Error('Data ou duração inválida');
    const end = new Date(+start + duration);
    if (end.toISOString().slice(0, 10) !== day || time < '08:00' || end.toISOString().slice(11, 16) > '22:30')
        throw Error('O bloco deve decorrer entre as 08:00 e as 22:30');
    assertCalendar(start, end);
    return { startTime: start, endTime: end };
}
export function splitOccurrence(l: LessonData, first: number, day: string, time: string, same: boolean) {
    if (!Number.isInteger(first) || first < 1 || first >= enrolled(l))
        throw Error('Número de inscritos inválido');
    assertCalendar(l.startTime, l.endTime);
    const target = same ? { startTime: l.startTime, endTime: l.endTime } : moveOccurrence(l, day, time);
    return { first, second: enrolled(l) - first, ...target };
}
export function evaluate(lessons: LessonData[], policy: Policy[], academic?: AcademicCalendar | null) {
    const active = new Map(policy.filter(p => p.isActive && !obsoleteRule(p.code)).map(p => [p.code, p]));
    active.set('CAMPUS_CALENDAR', { code: 'CAMPUS_CALENDAR', isActive: true, severity: 'ERRO', parameters: null });
    if (academic)
        active.set('ACADEMIC_CALENDAR', { code: 'ACADEMIC_CALENDAR', isActive: true, severity: 'ERRO', parameters: null });
    const findings: Finding[] = [];
    const applicable = new Map<string, Set<string>>();
    const affected = new Map<string, Set<string>>();
    const seen = new Set<string>();
    const mark = (code: string, l: LessonData) => {
        if (!active.has(code))
            return;
        if (!applicable.has(code))
            applicable.set(code, new Set());
        applicable.get(code)!.add(l.id);
    };
    const add = (code: string, l: LessonData, description: string, b?: LessonData) => {
        if (!active.has(code))
            return;
        const key = code + ':' + l.id + ':' + (b?.id ?? '');
        if (seen.has(key))
            return;
        seen.add(key);
        findings.push({ code, lessonId: l.id, relatedLessonId: b?.id, description, severity: active.get(code)!.severity });
        if (!affected.has(code))
            affected.set(code, new Set());
        affected.get(code)!.add(l.id);
        if (b)
            affected.get(code)!.add(b.id);
    };
    const days = new Map<string, LessonData[]>(), blocks = new Map<string, Map<string, LessonData[]>>();
    let max = 180;
    try {
        const n = JSON.parse(active.get('MAX_3H_CONSECUTIVAS')?.parameters ?? '{}').maxDurationMinutes;
        if (Number.isInteger(n) && n > 0)
            max = n;
    }
    catch { }
    for (const l of lessons) {
        mark('INVALID_INTERVAL', l);
        if (l.startTime >= l.endTime) {
            add('INVALID_INTERVAL', l, 'Fim não posterior ao início');
            continue;
        }
        mark('CAMPUS_CALENDAR', l);
        const issue = calendarIssue(l.startTime, l.endTime);
        if (issue)
            add('CAMPUS_CALENDAR', l, issue);
        if (academic) {
            mark('ACADEMIC_CALENDAR', l);
            const issue = academicIssue(l, academic);
            if (issue)
                add('ACADEMIC_CALENDAR', l, issue);
        }
        const day = l.startTime.toISOString().slice(0, 10);
        if (!days.has(day))
            days.set(day, []);
        days.get(day)!.push(l);
        for (const code of ['SHIFT_OVERLAP', 'MAX_3H_CONSECUTIVAS'])
            mark(code, l);
        if (l.teacherName?.trim())
            mark('TEACHER_OVERLAP', l);
        if (groups(l).length)
            mark('GROUP_OVERLAP', l);
        if (l.room)
            mark('ROOM_OVERLAP', l);
        if (!noRoom(l)) {
            if (need(l) && (!l.sourceRoom || l.room)) {
                mark('MISSING_ROOM', l);
                if (!l.room)
                    add('MISSING_ROOM', l, 'Sem sala atribuída');
            }
            if (l.room) {
                mark('ROOM_CAPACITY', l);
                mark('ROOM_OVERLAP', l);
                if (enrolled(l) > l.room.capacity)
                    add('ROOM_CAPACITY', l, `${enrolled(l)} inscritos / ${l.room.capacity} lugares`);
                if (need(l) && norm(need(l) ?? '') !== 'lab ista') {
                    mark('ROOM_TYPE', l);
                    if (!compatible(l, l.room))
                        add('ROOM_TYPE', l, `Requisito não confirmado no catálogo: ${need(l)}`);
                }
            }
        }
        for (const g of (groups(l).length ? groups(l) : ['shift:' + l.shiftId])) {
            const k = day + '|' + l.shift.courseId + '|' + g.split('~ads:')[0];
            if (!blocks.has(k))
                blocks.set(k, new Map());
            const groupBlocks = blocks.get(k)!;
            if (!groupBlocks.has(g))
                groupBlocks.set(g, []);
            groupBlocks.get(g)!.push(l);
        }
    }
    for (const day of days.values()) {
        day.sort((a, b) => +a.startTime - +b.startTime);
        for (let i = 0; i < day.length; i++) {
            const a = day[i];
            for (let j = i + 1; j < day.length && day[j].startTime < a.endTime; j++) {
                const b = day[j];
                if (!overlap(a, b))
                    continue;
                if (a.roomId && a.roomId === b.roomId)
                    add('ROOM_OVERLAP', a, 'Sala ocupada simultaneamente', b);
                if (shareShift(a, b))
                    add('SHIFT_OVERLAP', a, 'Turno em duas aulas simultâneas', b);
                if (shareGroup(a, b))
                    add('GROUP_OVERLAP', a, 'Turma em duas aulas simultâneas', b);
                if (a.teacherName?.trim() && b.teacherName?.trim() && searchFold(a.teacherName) === searchFold(b.teacherName))
                    add('TEACHER_OVERLAP', a, 'Docente atribuído a duas aulas simultâneas', b);
            }
        }
    }
    for (const groupBlocks of blocks.values())
        for (const key of groupBlocks.keys()) {
            const keys = [...groupBlocks.keys()];
            if (keys.some(k => k.startsWith(key + '~ads:')))
                continue;
            const block = [...new Map(keys.filter(k => groupMatch(k, key)).flatMap(k => groupBlocks.get(k)!).map(l => [l.id, l])).values()];
            block.sort((a, b) => +a.startTime - +b.startTime);
            let run: LessonData[] = [];
            let start = 0, end = 0;
            const flush = () => {
                if ((end - start) / 60000 > max)
                    for (const l of run)
                        add('MAX_3H_CONSECUTIVAS', l, `Bloco da UC de ${(end - start) / 60000} min; limite ${max} min`);
            };
            for (const l of block) {
                if (!run.length || +l.startTime > end) {
                    flush();
                    run = [l];
                    start = +l.startTime;
                    end = +l.endTime;
                }
                else {
                    run.push(l);
                    end = Math.max(end, +l.endTime);
                }
            }
            flush();
        }
    const metrics = [...active.keys()].map(code => {
        const evaluated = applicable.get(code)?.size ?? 0;
        const violations = affected.get(code)?.size ?? 0;
        return {
            code,
            evaluated,
            violations,
            unknownOrNotApplicable: lessons.length - evaluated,
            rate: evaluated ? 100 * violations / evaluated : null
        };
    });
    return { findings, metrics, total: lessons.length };
}
// A calendar belongs to one saved schedule. Semester is stored per occurrence,
// never inferred from the UC name alone. All dates are inclusive civil dates.
export type AcademicBreak = {
    start: string;
    end: string;
    scope: 'all' | 'course' | 'uc';
    target: string;
};
export type AcademicCalendar = {
    start1: string;
    end1: string;
    start2: string;
    end2: string;
    breaks: AcademicBreak[];
};
const DAY = 86400000, HALF = 1800000;
const civil = (d: Date) => d.toISOString().slice(0, 10);
function dateNumber(value: string) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
        throw Error('Indique datas válidas para o calendário.');
    const n = Date.parse(value + 'T00:00:00Z');
    if (!Number.isFinite(n) || civil(new Date(n)) !== value)
        throw Error('Data inválida: ' + value);
    return n;
}
export function validateAcademicCalendar(value: unknown): AcademicCalendar {
    if (!value || typeof value !== 'object')
        throw Error('Defina o calendário académico.');
    const c = value as AcademicCalendar;
    const [a, b, d, e] = [c.start1, c.end1, c.start2, c.end2].map(dateNumber);
    if (!(a <= b && b < d && d <= e) || e - a > 399 * DAY)
        throw Error('Datas dos semestres incompatíveis.');
    if (!Array.isArray(c.breaks))
        throw Error('Interrupções inválidas.');
    const breaks = c.breaks.map(x => {
        if (!x || !['all', 'course', 'uc'].includes(x.scope) || typeof x.target !== 'string')
            throw Error('Âmbito da interrupção inválido.');
        const from = dateNumber(x.start), to = dateNumber(x.end);
        if (from > to || from < a || to > e)
            throw Error('Interrupção fora do ano letivo ou com datas inválidas.');
        const target = x.scope === 'all' ? '' : x.target.trim();
        if (x.scope !== 'all' && !target)
            throw Error('Identifique o curso ou a UC da interrupção.');
        return { start: x.start, end: x.end, scope: x.scope, target };
    });
    return { start1: c.start1, end1: c.end1, start2: c.start2, end2: c.end2, breaks };
}
export function parseAcademicCalendar(json: string | null | undefined): AcademicCalendar | null {
    return json ? validateAcademicCalendar(JSON.parse(json)) : null;
}
export function semesterOn(day: string, c: AcademicCalendar): 1 | 2 | null {
    return day >= c.start1 && day <= c.end1 ? 1 : day >= c.start2 && day <= c.end2 ? 2 : null;
}
export const courseCodes = (l: LessonData) => (l.degreeSource ?? '').split(',').map(s => s.trim()).filter(Boolean);
const offeringIdentity = (l: LessonData) => JSON.stringify([courseCodes(l).map(searchFold).sort(), searchFold(l.shift.course.name), searchFold(l.shift.name)]);
export function teachingIdentity(l: LessonData, semester: number) {
    return JSON.stringify([offeringIdentity(l), semester]);
}
/** Classify the original CSV day using the inclusive end-of-semester cutoff.
 * Existing binary values are immutable when a saved schedule is used as a source. */
export function firstSemesterOn(day: string, end1: string): 0 | 1 {
    dateNumber(day);
    dateNumber(end1);
    return day <= end1 ? 1 : 0;
}
export function classifySemesters(lessons: LessonData[], calendar: AcademicCalendar, reclassify = false) {
    return lessons.map(l => {
        const day = l.date instanceof Date ? civil(l.date) : typeof l.date === 'string' ? l.date.slice(0, 10) : civil(l.startTime);
        const firstSemester = !reclassify && (l.firstSemester === 0 || l.firstSemester === 1) ? l.firstSemester : firstSemesterOn(day, calendar.end1);
        return { ...l, firstSemester };
    });
}
export function validateBreakTargets(c: AcademicCalendar, lessons: LessonData[]) {
    const codes = new Set(lessons.flatMap(courseCodes).map(searchFold)), ucs = new Set(lessons.map(l => searchFold(l.shift.course.name)));
    for (const b of c.breaks) {
        if (b.scope === 'course' && !codes.has(searchFold(b.target)))
            throw Error('Curso não encontrado: ' + b.target);
        if (b.scope === 'uc' && !ucs.has(searchFold(b.target)))
            throw Error('UC não encontrada: ' + b.target);
    }
}
const breakCache = new WeakMap<AcademicCalendar, Map<string, AcademicBreak[]>>();
function effectiveBreaks(l: LessonData, c: AcademicCalendar) {
    let cache = breakCache.get(c);
    if (!cache) {
        cache = new Map();
        breakCache.set(c, cache);
    }
    const key = JSON.stringify([l.shift.course.name, l.degreeSource]);
    const found = cache.get(key);
    if (found)
        return found;
    const uc = c.breaks.filter(b => b.scope === 'uc' && searchFold(b.target) === searchFold(l.shift.course.name));
    const general = c.breaks.filter(b => b.scope === 'all');
    const codes = courseCodes(l);
    // Specific lists replace general lists; for a shared lesson, every participating
    // course must be open. A UC-specific list overrides both levels.
    const result = uc.length ? uc : codes.length ? [...new Set(codes.flatMap(code => {
        const specific = c.breaks.filter(b => b.scope === 'course' && searchFold(b.target) === searchFold(code));
        return specific.length ? specific : general;
    }))] : general;
    cache.set(key, result);
    return result;
}
export function academicIssue(l: LessonData, c: AcademicCalendar): string | null {
    const day = civil(l.startTime), semester = semesterOn(day, c);
    if (!semester)
        return 'Data fora dos semestres letivos';
    if (l.firstSemester !== 1 && l.firstSemester !== 0)
        return 'Semestre da aula por definir';
    if (semester !== (l.firstSemester === 1 ? 1 : 2))
        return 'A aula pertence ao ' + (l.firstSemester === 1 ? 1 : 2) + '.º semestre';
    if (effectiveBreaks(l, c).some(b => day >= b.start && day <= b.end))
        return 'Interrupção letiva';
    return null;
}
export function assertAcademic(l: LessonData, c: AcademicCalendar | null | undefined) {
    if (c) {
        const issue = academicIssue(l, c);
        if (issue)
            throw Error(issue);
    }
}
/** Generate within the declared semesters; preserve count/duration. Saturdays are
 * searched only after every legal weekday has been tried. No room is invented. */
export function generateAcademicSchedule(input: LessonData[], rooms: RoomData[], policy: Policy[], source: AcademicCalendar, target: AcademicCalendar, move = true) {
    if (!input.length)
        throw Error('Horário sem aulas');
    validateBreakTargets(target, input);
    const original = classifySemesters(input, source);
    const lists = new Map<string, number[]>(), eligible = new Map<string, RoomData[]>(), orderedDays = new Map<number[], Map<number, number[]>>();
    const weekday = (t: number) => ((Math.floor(t / DAY) + 4) % 7 + 7) % 7;
    const dayOptions = (l: LessonData) => {
        const key = JSON.stringify([l.firstSemester, l.shift.course.name, l.degreeSource]);
        let days = lists.get(key);
        if (!days) {
            const from = dateNumber(l.firstSemester === 1 ? target.start1 : target.start2), to = dateNumber(l.firstSemester === 1 ? target.end1 : target.end2);
            const interruptions = effectiveBreaks(l, target);
            days = [];
            for (let t = from; t <= to; t += DAY) {
                const d = new Date(t), day = civil(d);
                if (weekday(t) === 0 || nationalAndLisbonHolidays(d.getUTCFullYear()).has(day) || interruptions.some(b => day >= b.start && day <= b.end))
                    continue;
                days.push(t);
            }
            lists.set(key, days);
        }
        return days;
    };
    const orderDays = (available: number[], pref: number) => {
        let cache = orderedDays.get(available);
        if (!cache) {
            cache = new Map();
            orderedDays.set(available, cache);
        }
        let result = cache.get(pref);
        if (!result) {
            result = [...available].sort((a, b) => Number(weekday(a) === 6) - Number(weekday(b) === 6) || Math.abs(a - pref) - Math.abs(b - pref) || a - b);
            cache.set(pref, result);
        }
        return result;
    };
    const roomsFor = (l: LessonData) => {
        const key = JSON.stringify([enrolled(l), need(l)]);
        let r = eligible.get(key);
        if (!r) {
            r = rooms.filter(x => x.capacity >= enrolled(l) && compatible(l, x)).sort((a, b) => a.capacity - b.capacity || a.name.localeCompare(b.name));
            eligible.set(key, r);
        }
        return r;
    };
    const preferred = (l: LessonData) => dateNumber(l.firstSemester === 1 ? target.start1 : target.start2) + (dateNumber(civil(l.startTime)) - dateNumber(l.firstSemester === 1 ? source.start1 : source.start2));
    const sorted = [...original].sort((a, b) => roomsFor(a).length - roomsFor(b).length || enrolled(b) - enrolled(a) || +a.startTime - +b.startTime || a.id.localeCompare(b.id));
    // A day has at most 29 half-hour blocks (08:00–22:30). Index occupancy
    // by resource, rather than scanning hundreds of lessons for every candidate.
    type DayState = {
        rooms: Map<string, number>;
        shifts: Map<string, number>;
        children: Map<string, number>;
        groups: Map<string, Map<string, number>>;
        ucGroups: Map<string, Map<string, number>>;
    };
    const buckets = new Map<number, DayState>(), chosen = new Map<string, LessonData>(), changes = new Map<string, LessonData>(), unresolved: string[] = [];
    const OPEN = 8 * 3600000;
    const slotMask = (time: number, duration: number) => {
        const a = Math.floor((time - OPEN) / HALF), b = Math.ceil((time + duration - OPEN) / HALF);
        return (2 ** b - 2 ** a) >>> 0;
    };
    const root = (g: string) => g.split('~ads:')[0];
    const stateFor = (day: number) => {
        let state = buckets.get(day);
        if (!state) {
            state = { rooms: new Map(), shifts: new Map(), children: new Map(), groups: new Map(), ucGroups: new Map() };
            buckets.set(day, state);
        }
        return state;
    };
    const setMask = (map: Map<string, number>, key: string, mask: number) => map.set(key, (map.get(key) ?? 0) | mask);
    const setGroupMask = (map: Map<string, Map<string, number>>, key: string, g: string, mask: number) => {
        let inner = map.get(key);
        if (!inner) {
            inner = new Map();
            map.set(key, inner);
        }
        setMask(inner, g, mask);
    };
    const groupMask = (map: Map<string, Map<string, number>>, key: string, g: string) => {
        let mask = 0;
        for (const [other, bits] of map.get(key) ?? [])
            if (groupMatch(g, other))
                mask |= bits;
        return mask;
    };
    const reserve = (l: LessonData) => {
        const day = dateNumber(civil(l.startTime)), state = stateFor(day), mask = slotMask(+l.startTime - day, +l.endTime - +l.startTime);
        if (l.roomId)
            setMask(state.rooms, l.roomId, mask);
        setMask(state.shifts, l.shiftId, mask);
        if (l.shift.parentShiftId)
            setMask(state.children, l.shift.parentShiftId, mask);
        const gs = groups(l);
        for (const g of gs)
            setGroupMask(state.groups, root(g), g, mask);
        for (const g of gs.length ? gs : ['shift:' + l.shiftId])
            setGroupMask(state.ucGroups, l.shift.courseId + '|' + root(g), g, mask);
        chosen.set(l.id, l);
    };
    let max = 180;
    const rule = policy.find(p => p.code === 'MAX_3H_CONSECUTIVAS' && p.isActive);
    if (rule) {
        try {
            const n = JSON.parse(rule.parameters ?? '{}').maxDurationMinutes;
            if (Number.isInteger(n) && n > 0)
                max = n;
        }
        catch { }
    }
    const tooLong = (mask: number, occupied: number) => {
        const union = mask | occupied;
        let start = 0, end = 28;
        while (start < 29 && !(mask & (1 << start)))
            start++;
        while (end >= 0 && !(mask & (1 << end)))
            end--;
        while (start > 0 && (union & (1 << (start - 1))))
            start--;
        while (end < 28 && (union & (1 << (end + 1))))
            end++;
        return (end - start + 1) * 30 > max;
    };
    for (const l of sorted) {
        const duration = +l.endTime - +l.startTime, oldTime = +l.startTime - dateNumber(civil(l.startTime)), pref = preferred(l), available = dayOptions(l);
        if (duration <= 0)
            throw Error('Duração inválida: ' + l.shift.name);
        const days = move ? orderDays(available, pref) : available.includes(pref) ? [pref] : [];
        let result: LessonData | undefined, legalFallback: LessonData | undefined, temporalFallback: LessonData | undefined;
        const catalog = roomsFor(l), needsRoom = !noRoom(l), unavoidable = !!rule && duration > max * 60000, gs = groups(l);
        for (const day of days) {
            const limit = (weekday(day) === 6 ? 18.5 : 22.5) * 3600000, state = stateFor(day);
            let busy = (state.shifts.get(l.shiftId) ?? 0) | (state.children.get(l.shiftId) ?? 0);
            if (l.shift.parentShiftId)
                busy |= state.shifts.get(l.shift.parentShiftId) ?? 0;
            for (const g of gs)
                busy |= groupMask(state.groups, root(g), g);
            const ucMasks = rule && !unavoidable ? (gs.length ? gs : ['shift:' + l.shiftId]).map(g => groupMask(state.ucGroups, l.shift.courseId + '|' + root(g), g)) : [];
            const times: number[] = [];
            if (oldTime >= OPEN && oldTime + duration <= limit)
                times.push(oldTime);
            if (move)
                for (let t = OPEN; t + duration <= limit; t += HALF)
                    if (t !== oldTime)
                        times.push(t);
            for (const time of times) {
                const mask = slotMask(time, duration);
                const make = (): LessonData => ({
                    ...l,
                    startTime: new Date(day + time),
                    endTime: new Date(day + time + duration),
                    room: null,
                    roomId: null,
                    sourceRoom: null
                });
                legalFallback ??= make();
                if ((busy & mask) || ucMasks.some(m => tooLong(mask, m)))
                    continue;
                temporalFallback ??= make();
                if (!needsRoom) {
                    result = make();
                    break;
                }
                if (!catalog.length)
                    break;
                const room = catalog.find(r => !((state.rooms.get(r.id) ?? 0) & mask));
                if (room) {
                    result = { ...make(), room, roomId: room.id };
                    break;
                }
            }
            if (result || (!catalog.length && temporalFallback))
                break;
        }
        if (!result) {
            if (!legalFallback)
                throw Error('Sem bloco permitido no ' + (l.firstSemester === 1 ? 1 : 2) + '.º semestre para ' + l.shift.name + '. Alargue o calendário ou altere as interrupções.');
            result = temporalFallback ?? legalFallback;
            unresolved.push(l.id);
        }
        else if (unavoidable)
            unresolved.push(l.id);
        else
            changes.set(l.id, result);
        reserve(result);
    }
    const lessons = original.map(l => chosen.get(l.id)!);
    if (lessons.length !== input.length || lessons.some((l, i) => calendarIssue(l.startTime, l.endTime) || academicIssue(l, target) || teachingIdentity(l, l.firstSemester!) !== teachingIdentity(original[i], original[i].firstSemester!) || +l.endTime - +l.startTime !== +original[i].endTime - +original[i].startTime))
        throw Error('A geração não respeita o calendário ou o semestre de origem.');
    return { lessons, changes, unresolved, total: lessons.length };
}


export type EvaluationResult = ReturnType<typeof evaluate>;
