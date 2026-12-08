// Testes de sugestão de salas e de cenários. Uso: npm run test:scenarios
import assert from 'node:assert/strict';
import { defaultRuleConfigs } from '../src/lib/timetable/engine';
import { suggestRooms } from '../src/lib/timetable/roomAllocation';
import { simulateChanges } from '../src/lib/timetable/scenario';
import type { LessonRecord, RoomRecord } from '../src/lib/timetable/types';

const H = 3_600_000, base = 1_700_000_000_000;
let n = 0;
const lesson = (o: Partial<LessonRecord> & { startH?: number; endH?: number } = {}): LessonRecord => {
  const { startH = 0, endH = 2, ...rest } = o;
  return {
    id: `l${n++}`, courseId: 'C1', courseAcronym: 'UC1', shiftId: 'S1', shiftName: 'S1', classGroup: 'T1', enrolled: 20,
    requestedFeature: null, needsRoom: true, roomId: null, roomName: null, roomCapacity: null, roomType: null, roomFeatures: [],
    professorId: null, professorName: null, start: base + startH * H, end: base + endH * H, dayKey: 20261208, ...rest,
  };
};
const room = (id: string, capacity: number, features: string[] = []): RoomRecord => ({ id, name: id, building: null, capacity, capacityExam: 0, type: features[0] ?? 'Normal', features });
const rooms = [room('Pequena', 25), room('Media', 40), room('Grande', 100), room('Lab', 30, ['Laboratório de Informática'])];
const test = (name: string, fn: () => void) => { fn(); console.log('✔', name); };

test('escolhe a menor sala que cabe (menor desperdício)', () => {
  const [s] = suggestRooms([lesson({ enrolled: 22 })], rooms, { mode: 'unassigned' });
  assert.equal(s.roomId, 'Pequena');
});
test('respeita a característica pedida', () => {
  const [s] = suggestRooms([lesson({ enrolled: 20, requestedFeature: 'Laboratório de Informática' })], rooms, { mode: 'unassigned' });
  assert.equal(s.roomId, 'Lab');
});
test('aulas em simultâneo recebem salas diferentes', () => {
  const ls = [lesson({ enrolled: 20, shiftId: 'A' }), lesson({ enrolled: 20, shiftId: 'B' })];
  const s = suggestRooms(ls, rooms, { mode: 'unassigned' });
  assert.notEqual(s[0].roomId, s[1].roomId);
});
test('não usa salas ocupadas por aulas já alocadas', () => {
  const ls = [lesson({ enrolled: 20, roomId: 'Pequena', roomName: 'Pequena', roomCapacity: 25 }), lesson({ enrolled: 20, shiftId: 'B' })];
  const s = suggestRooms(ls, rooms, { mode: 'unassigned' });
  assert.equal(s.length, 1);
  assert.notEqual(s[0].roomId, 'Pequena');
});
test('sem sala compatível devolve motivo', () => {
  const [s] = suggestRooms([lesson({ enrolled: 500 })], rooms, { mode: 'unassigned' });
  assert.equal(s.status, 'SEM_SALA');
  assert.ok(s.reason);
});
test('mantém a mesma sala para o mesmo turno (estabilidade)', () => {
  const ls = [lesson({ enrolled: 30, startH: 0, endH: 1 }), lesson({ enrolled: 30, startH: 24, endH: 25, dayKey: 20261209 })];
  const s = suggestRooms(ls, rooms, { mode: 'unassigned' });
  assert.equal(s[0].roomId, s[1].roomId);
});
test('desdobrar turno sobrelotado resolve capacidade e mostra o impacto', () => {
  const ls = [lesson({ enrolled: 50, roomId: 'Media', roomName: 'Media', roomCapacity: 40, professorId: 'P', professorName: 'Prof' })];
  const r = simulateChanges(ls, [{ kind: 'splitShift', shiftId: 'S1', parts: 2, professorForNewParts: 'none', autoRooms: true }], defaultRuleConfigs(), rooms);
  const cap = r.impacts[0].deltaByRule.find((d) => d.ruleCode === 'ROOM_CAPACITY');
  assert.deepEqual([cap?.before, cap?.after], [1, 0]);
  assert.equal(r.final.lessons.length, 2);
  assert.ok(r.final.lessons.every((l) => l.roomId !== null), 'a nova aula recebeu sala');
  assert.ok(r.impacts[0].penaltyDelta < 0);
  assert.equal(r.final.newShifts.length, 2);
});
test('desdobrar com o mesmo docente em paralelo introduz sobreposição de docente', () => {
  const ls = [lesson({ enrolled: 50, roomId: 'Grande', roomName: 'Grande', roomCapacity: 100, professorId: 'P', professorName: 'Prof' })];
  const r = simulateChanges(ls, [{ kind: 'splitShift', shiftId: 'S1', professorForNewParts: 'same', autoRooms: true }], defaultRuleConfigs(), rooms);
  assert.ok(r.impacts[0].introduced.some((v) => v.ruleCode === 'PROFESSOR_OVERLAP'));
});
test('mudar docente para quem já tem aula nesse horário cria conflito; cada mudança tem impacto próprio', () => {
  const ls = [
    lesson({ shiftId: 'A', roomId: 'Media', roomName: 'Media', roomCapacity: 40, professorId: 'P1', professorName: 'Ana' }),
    lesson({ shiftId: 'B', roomId: 'Grande', roomName: 'Grande', roomCapacity: 100, professorId: 'P2', professorName: 'Rui' }),
  ];
  const r = simulateChanges(ls, [
    { kind: 'changeProfessor', shiftId: 'A', professorId: 'P3', professorName: 'Eva' },
    { kind: 'changeProfessor', shiftId: 'A', professorId: 'P2', professorName: 'Rui' },
  ], defaultRuleConfigs(), rooms);
  assert.equal(r.impacts[0].introduced.length, 0);
  assert.ok(r.impacts[1].introduced.some((v) => v.ruleCode === 'PROFESSOR_OVERLAP'));
  assert.ok(r.impacts[1].penaltyDelta > 0);
});
