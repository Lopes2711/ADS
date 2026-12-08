// Testes do motor de regras (puro). Uso: npm run test:rules
import assert from 'node:assert/strict';
import { evaluateLessons, defaultRuleConfigs } from '../src/lib/timetable/engine';
import type { LessonRecord } from '../src/lib/timetable/types';

const H = 3_600_000;
const base = new Date(2026, 11, 8).getTime();
let n = 0;
const lesson = (o: Partial<LessonRecord> & { startH: number; endH: number }): LessonRecord => {
  const { startH, endH, ...rest } = o;
  return {
    id: `l${n++}`, courseId: 'C1', courseAcronym: 'UC1', shiftId: 'S1', shiftName: 'S1', classGroup: 'T1', enrolled: 20,
    requestedFeature: null, needsRoom: true, roomId: 'R1', roomName: 'R1', roomCapacity: 30, roomType: 'Normal', roomFeatures: [],
    professorId: null, professorName: null, start: base + startH * H, end: base + endH * H, dayKey: 20261208, ...rest,
  };
};
const run = (ls: LessonRecord[], code: string) => evaluateLessons(ls, defaultRuleConfigs()).violations.filter((v) => v.ruleCode === code);
const test = (name: string, fn: () => void) => { fn(); console.log('✔', name); };

test('fim igual ao início é um intervalo inválido', () => {
  assert.equal(run([lesson({ startH: 10, endH: 10 })], 'VALID_INTERVAL').length, 1);
});
test('fim anterior ao início é um intervalo inválido', () => {
  assert.equal(run([lesson({ startH: 10, endH: 9 })], 'VALID_INTERVAL').length, 1);
});
test('intervalo normal é válido', () => {
  assert.equal(run([lesson({ startH: 8, endH: 10 })], 'VALID_INTERVAL').length, 0);
});
test('mancha horária aceita dias úteis e sábado entre as 08:00 e as 23:00', () => {
  const saturdayStart = new Date(2026, 11, 12, 8).getTime();
  const saturdayEnd = new Date(2026, 11, 12, 10).getTime();
  const saturday = lesson({ startH: 8, endH: 10, start: saturdayStart, end: saturdayEnd, dayKey: 20261212 });
  assert.equal(run([lesson({ startH: 8, endH: 10 }), lesson({ startH: 22, endH: 23 }), saturday], 'SCHEDULE_WINDOW').length, 0);
});
test('mancha horária rejeita início antes das 08:00 e fim depois das 23:00', () => {
  assert.equal(run([lesson({ startH: 7, endH: 9 }), lesson({ startH: 22, endH: 23.5 })], 'SCHEDULE_WINDOW').length, 2);
});
test('mancha horária rejeita aulas ao domingo', () => {
  const sundayStart = new Date(2026, 11, 13, 9).getTime();
  const sundayEnd = new Date(2026, 11, 13, 10).getTime();
  assert.equal(run([lesson({ startH: 9, endH: 10, start: sundayStart, end: sundayEnd, dayKey: 20261213 })], 'SCHEDULE_WINDOW').length, 1);
});
test('2h + 2h seguidas da mesma UC/turma violam as 3h', () => {
  assert.equal(run([lesson({ startH: 0, endH: 2, shiftId: 'A' }), lesson({ startH: 2, endH: 4, shiftId: 'B', roomId: 'R2' })], 'MAX_3H_CONSECUTIVAS').length, 1);
});
test('1,5h + 1,5h seguidas (3h exatas) não violam', () => {
  assert.equal(run([lesson({ startH: 0, endH: 1.5, shiftId: 'A' }), lesson({ startH: 1.5, endH: 3, shiftId: 'B', roomId: 'R2' })], 'MAX_3H_CONSECUTIVAS').length, 0);
});
test('aulas com intervalo não são "seguidas"', () => {
  assert.equal(run([lesson({ startH: 0, endH: 2, shiftId: 'A' }), lesson({ startH: 3, endH: 5, shiftId: 'B', roomId: 'R2' })], 'MAX_3H_CONSECUTIVAS').length, 0);
});
test('UCs diferentes seguidas não violam', () => {
  assert.equal(run([lesson({ startH: 0, endH: 2 }), lesson({ startH: 2, endH: 4, courseId: 'C2', shiftId: 'B', roomId: 'R2' })], 'MAX_3H_CONSECUTIVAS').length, 0);
});
test('limite configurável pela regra (parâmetro)', () => {
  const cfg = defaultRuleConfigs().map((c) => (c.code === 'MAX_3H_CONSECUTIVAS' ? { ...c, params: { maxDurationMinutes: 90 } } : c));
  const r = evaluateLessons([lesson({ startH: 0, endH: 2 })], cfg).violations.filter((v) => v.ruleCode === 'MAX_3H_CONSECUTIVAS');
  assert.equal(r.length, 1);
});
test('regra desativada não gera violações', () => {
  const cfg = defaultRuleConfigs().map((c) => (c.code === 'ROOM_OVERLAP' ? { ...c, isActive: false } : c));
  assert.equal(evaluateLessons([lesson({ startH: 0, endH: 2 }), lesson({ startH: 1, endH: 3, shiftId: 'B' })], cfg).violations.filter((v) => v.ruleCode === 'ROOM_OVERLAP').length, 0);
});
test('sala e docente em simultâneo', () => {
  const ls = [lesson({ startH: 0, endH: 2, professorId: 'P' }), lesson({ startH: 1, endH: 3, shiftId: 'B', professorId: 'P' })];
  assert.equal(run(ls, 'ROOM_OVERLAP').length, 1);
  assert.equal(run(ls, 'PROFESSOR_OVERLAP').length, 1);
});
test('aulas encostadas (fim == início) não se sobrepõem', () => {
  assert.equal(run([lesson({ startH: 0, endH: 2 }), lesson({ startH: 2, endH: 4, shiftId: 'B' })], 'ROOM_OVERLAP').length, 0);
});
test('capacidade, característica pedida e sala em falta', () => {
  assert.equal(run([lesson({ startH: 0, endH: 1, enrolled: 40 })], 'ROOM_CAPACITY').length, 1);
  assert.equal(run([lesson({ startH: 0, endH: 1, requestedFeature: 'Laboratório de Informática' })], 'ROOM_TYPE').length, 1);
  assert.equal(run([lesson({ startH: 0, endH: 1, requestedFeature: 'Laboratório de Informática', roomFeatures: ['Laboratório de Informática'] })], 'ROOM_TYPE').length, 0);
  assert.equal(run([lesson({ startH: 0, endH: 1, roomId: null, roomName: null })], 'MISSING_ROOM').length, 1);
  assert.equal(run([lesson({ startH: 0, endH: 1, roomId: null, roomName: null, needsRoom: false })], 'MISSING_ROOM').length, 0);
});


test('uma penalização hard prevalece sobre qualquer penalização soft', () => {
  const lessons = Array.from({ length: 10 }, (_, i) => lesson({
    startH: 8 + i,
    endH: 9 + i,
    roomId: null,
    roomName: null,
  }));
  const softConfigs = defaultRuleConfigs().map((config) => ({
    ...config,
    isActive: config.code === 'MISSING_ROOM',
    severity: config.code === 'MISSING_ROOM' ? 'AVISO' as const : config.severity,
    weight: config.code === 'MISSING_ROOM' ? 100 : config.weight,
  }));
  const hardConfigs = defaultRuleConfigs().map((config) => ({
    ...config,
    isActive: config.code === 'VALID_INTERVAL',
    severity: config.code === 'VALID_INTERVAL' ? 'ERRO' as const : config.severity,
    weight: config.code === 'VALID_INTERVAL' ? 1 : config.weight,
  }));
  const softOnly = evaluateLessons(lessons, softConfigs);
  const hardOnly = evaluateLessons([lesson({ startH: 8, endH: 7 })], hardConfigs);
  assert.ok(softOnly.softPenalty > 0);
  assert.ok(softOnly.penalty < 1);
  assert.equal(hardOnly.hardPenalty, 1);
  assert.ok(hardOnly.penalty > softOnly.penalty);
});


test('timestamps inválidos são sinalizados sem interromper a avaliação', () => {
  const invalid = lesson({ startH: 8, endH: 9, start: Number.NaN, end: Number.POSITIVE_INFINITY });
  assert.equal(run([invalid], 'VALID_INTERVAL').length, 1);
  assert.equal(run([invalid], 'SCHEDULE_WINDOW').length, 1);
});
