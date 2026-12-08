import test from 'node:test';
import assert from 'node:assert/strict';
import { searchFold, lessonSearchText, firstSemesterOn, validateAcademicCalendar, classifySemesters, teachingIdentity, academicIssue, assertAcademic, generateAcademicSchedule, calendarIssue, evaluate, validateBreakTargets } from '../src/domain/scheduling/engine.ts';
const source = { start1: '2022-09-01', end1: '2023-01-31', start2: '2023-02-01', end2: '2023-06-30', breaks: [] };
const target = { start1: '2026-09-14', end1: '2026-12-19', start2: '2027-02-08', end2: '2027-06-05', breaks: [] };
const room = { id: 'r', name: 'Auditório Á', capacity: 40, type: 'Normal', features: [{ name: 'Normal' }] };
const lesson = (id, date = '2022-10-03', extra = {}) => ({
    id,
    startTime: new Date(date + 'T09:00Z'),
    endTime: new Date(date + 'T10:30Z'),
    shiftId: 's',
    roomId: 'r',
    shift: {
        name: '0123TP01',
        courseId: 'uc',
        course: { name: 'Gestão e Finanças' },
        enrolledStudents: 30,
        roomTypeReq: 'Normal'
    },
    room,
    degreeSource: 'LEI',
    groups: 'T1',
    ...extra
});
const at = (l, date, start = '09:00', end = '10:30') => ({ ...l, startTime: new Date(date + 'T' + start + 'Z'), endTime: new Date(date + 'T' + end + 'Z') });
const breakOf = (scope, target, start = '2026-11-02', end = '2026-11-06') => ({ scope, target, start, end });
const p = code => ({ code, isActive: true, severity: 'ERRO', parameters: null });
test('pesquisa sem acentos, maiúsculas e marcas combinadas', () => {
    assert.equal(searchFold('  GESTÃO, AçÃO e Cafe\u0301  '), 'gestao, acao e cafe');
    const text = lessonSearchText(lesson('a'));
    assert.ok(text.includes('gestao e financas'));
    assert.ok(text.includes('auditorio a'));
    assert.ok(text.includes('0123tp01'));
});
test('regra antiga dos docentes nunca integra a avaliação', () => {
    const r = evaluate([lesson('a')], [p('PROFESSOR_OVERLAP'), p('OVERLAP_PROFESSOR')]);
    assert.ok(r.metrics.every(m => !m.code.includes('PROFESSOR')));
});
test('validação estrita dos dois semestres, datas e interrupções inclusivas', () => {
    assert.deepEqual(validateAcademicCalendar(target), target);
    assert.throws(() => validateAcademicCalendar({ ...target, start2: '2026-12-19' }));
    assert.throws(() => validateAcademicCalendar({ ...target, end1: '2026-11-31' }));
    assert.throws(() => validateAcademicCalendar({ ...target, breaks: [breakOf('all', '', '2026-09-01', '2026-10-01')] }));
    assert.throws(() => validateAcademicCalendar({ ...target, breaks: [breakOf('course', '')] }));
    const breaks = Array.from({ length: 100 }, () => breakOf('all', ''));
    assert.equal(validateAcademicCalendar({ ...target, breaks }).breaks.length, 100);
});
test('mesma UC em cursos/turnos diferentes conserva o semestre observado', () => {
    const a = lesson('a'), b = lesson('b', '2023-03-01', { degreeSource: 'LG', shiftId: 's2', shift: { ...a.shift, name: '0123TP02' } });
    const ls = classifySemesters([a, b], source);
    assert.deepEqual(ls.map(l => l.firstSemester), [1, 0]);
    assert.notEqual(teachingIdentity(ls[0], 1), teachingIdentity(ls[1], 0));
    const result = generateAcademicSchedule(ls, [room], [], source, target);
    assert.deepEqual(result.lessons.map(l => l.firstSemester), [1, 0]);
    assert.ok(result.lessons.every(l => !academicIssue(l, target)));
});
test('turno em ambos os semestres preserva as ocorrências comprovadas', () => {
    const a = lesson('a'), b = lesson('b', '2023-03-01');
    assert.deepEqual(classifySemesters([a, b], source).map(l => l.firstSemester), [1, 0]);
});
test('UC específica substitui curso; curso específico substitui lista geral', () => {
    const c = { ...target, breaks: [breakOf('all', ''), breakOf('course', 'LEI', '2026-11-09', '2026-11-13'), breakOf('uc', 'Gestao e Financas', '2026-11-16', '2026-11-20')] };
    const a = { ...lesson('a'), firstSemester: 1 };
    assert.equal(academicIssue(at(a, '2026-11-02'), c), null);
    assert.equal(academicIssue(at(a, '2026-11-09'), c), null);
    assert.equal(academicIssue(at(a, '2026-11-16'), c), 'Interrupção letiva');
    assert.equal(academicIssue(at(a, '2026-11-20'), c), 'Interrupção letiva');
    const other = { ...a, shift: { ...a.shift, course: { name: 'Outra UC' } } };
    assert.equal(academicIssue(at(other, '2026-11-02'), c), null);
    assert.equal(academicIssue(at(other, '2026-11-09'), c), 'Interrupção letiva');
    assert.equal(academicIssue(at({ ...other, degreeSource: 'LG' }, '2026-11-02'), c), 'Interrupção letiva');
});
test('aula comum a dois cursos respeita o calendário efetivo de ambos', () => {
    const c = { ...target, breaks: [breakOf('all', ''), breakOf('course', 'LEI', '2026-11-09', '2026-11-13')] };
    const l = { ...lesson('a'), firstSemester: 1, degreeSource: 'LEI, LG' };
    assert.equal(academicIssue(at(l, '2026-11-03'), c), 'Interrupção letiva');
    assert.equal(academicIssue(at(l, '2026-11-10'), c), 'Interrupção letiva');
    assert.throws(() => validateBreakTargets({ ...c, breaks: [breakOf('course', 'NAOEXISTE')] }, [l]));
});
test('sábado só após esgotar blocos úteis, inclusive a data original ao sábado', () => {
    const src = { start1: '2022-10-01', end1: '2022-10-01', start2: '2023-02-01', end2: '2023-02-01', breaks: [] };
    const c = { start1: '2026-10-09', end1: '2026-10-10', start2: '2027-02-08', end2: '2027-02-08', breaks: [] };
    const a = lesson('a', '2022-10-01');
    const one = generateAcademicSchedule([a], [room], [], src, c);
    assert.equal(one.lessons[0].startTime.getUTCDay(), 5);
    const many = Array.from({ length: 10 }, (_, i) => ({ ...a, id: String(i), startTime: new Date('2022-10-01T08:00Z'), endTime: new Date('2022-10-01T10:00Z') }));
    const result = generateAcademicSchedule(many, [room], [], src, c);
    assert.ok(result.lessons.some(l => l.startTime.getUTCDay() === 6));
    assert.equal(result.unresolved.length, 0);
    assert.ok(result.lessons.every(l => !calendarIssue(l.startTime, l.endTime)));
});
test('geração preserva todas as aulas e duração mesmo sem sala, sem cruzar semestres', () => {
    const a = lesson('a'), b = lesson('b', '2023-03-01', { enrolled: 1000 });
    const c = { ...target, breaks: [breakOf('all', '', '2026-09-14', '2026-12-18')] };
    const result = generateAcademicSchedule([a, b], [room], [], source, c);
    assert.equal(result.lessons.length, 2);
    assert.equal(result.unresolved.length, 1);
    assert.equal(result.lessons[0].startTime.toISOString().slice(0, 10), '2026-12-19');
    assert.ok(result.lessons.every(l => !academicIssue(l, c) && !calendarIssue(l.startTime, l.endTime) && +l.endTime - +l.startTime === 5400000));
});
test('se não há bloco permitido, geração falha sem perder aulas nem mudar semestre', () => {
    const c = { ...target, breaks: [breakOf('all', '', '2026-09-14', '2026-12-19')] };
    assert.throws(() => generateAcademicSchedule([lesson('a')], [room], [], source, c), /Sem bloco permitido/);
});
test('alteração ad hoc e auditoria bloqueiam interrupção e semestre errado', () => {
    const a = { ...lesson('a'), firstSemester: 1 };
    const c = { ...target, breaks: [breakOf('all', '')] };
    assert.throws(() => assertAcademic(at(a, '2027-03-01'), c), /1.º semestre/);
    assert.throws(() => assertAcademic(at(a, '2026-11-04'), c), /Interrupção/);
    assert.doesNotThrow(() => assertAcademic(at(a, '2026-11-07'), c));
    assert.equal(evaluate([at(a, '2027-03-01')], [], c).findings[0].code, 'ACADEMIC_CALENDAR');
});
test('Dia até ao fim do primeiro semestre inclusive tem 1; qualquer dia posterior tem 0', () => {
    const c = { ...source, end1: '2022-12-20' };
    const ls = classifySemesters([lesson('a', '2022-12-20'), lesson('b', '2022-12-21'), lesson('c', '2023-01-10', { degreeSource: 'LG' }), lesson('d', '2023-07-01')], c);
    assert.deepEqual(ls.map(l => l.firstSemester), [1, 0, 0, 0]);
    assert.equal(firstSemesterOn('2022-12-20', c.end1), 1);
    assert.equal(classifySemesters([{ ...lesson('x', '2022-12-21'), firstSemester: 1 }], c, true)[0].firstSemester, 0);
});
test('novo horário no mesmo ano tem janelas independentes e preserva o indicador binário', () => {
    const src = { ...source, end1: '2022-12-20' };
    const dst = {
        start1: '2022-09-12',
        end1: '2022-11-30',
        start2: '2023-01-09',
        end2: '2023-05-30',
        breaks: [breakOf('all', '', '2022-10-03', '2022-10-07')]
    };
    const old = classifySemesters([lesson('a', '2022-10-03'), lesson('b', '2022-12-21')], src);
    const plan = generateAcademicSchedule(old, [room], [], src, dst);
    assert.deepEqual(plan.lessons.map(l => l.firstSemester), [1, 0]);
    assert.ok(plan.lessons.every(l => !academicIssue(l, dst)));
    assert.equal(old[1].startTime.toISOString().slice(0, 10), '2022-12-21');
    assert.equal(src.breaks.length, 0);
});

test('classificação usa Dia do CSV e não a hora de início', () => {
    const l = { ...lesson('a', '2023-02-02'), date: '2023-01-31T00:00:00Z' };
    assert.equal(classifySemesters([l], source)[0].firstSemester, 1);
});

test('uma versão gerada pode ser referência de outro ano sem reclassificar a UC', () => {
    const old = classifySemesters([lesson('a'), lesson('b', '2023-03-01')], source);
    const first = generateAcademicSchedule(old, [room], [], source, target);
    const next = { start1: '2027-09-13', end1: '2028-01-21', start2: '2028-02-07', end2: '2028-06-02', breaks: [] };
    const second = generateAcademicSchedule(first.lessons, [room], [], target, next);
    assert.deepEqual(second.lessons.map(l => l.firstSemester), [1, 0]);
    assert.ok(second.lessons.every(l => !academicIssue(l, next)));
});
