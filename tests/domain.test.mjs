import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, suggestions } from '../src/domain/scheduling/engine.ts';
const p = (code, parameters = null) => ({ code, isActive: true, severity: 'ERRO', parameters });
const room = { id: 'r', name: 'R', capacity: 40, type: 'Normal', features: [{ name: 'Normal' }] };
const l = (id, start, end, extra = {}) => ({
    id,
    startTime: new Date('2022-10-01T' + start + ':00Z'),
    endTime: new Date('2022-10-01T' + end + ':00Z'),
    shiftId: 's',
    roomId: 'r',
    shift: { name: 'T', courseId: 'uc', course: { name: 'UC' }, enrolledStudents: 30, roomTypeReq: 'Normal' },
    room,
    groups: 'G1',
    ...extra
});
test('duração consecutiva 210 minutos e configuração 240', () => {
    const ls = [l('a', '09:00', '10:30'), l('b', '10:30', '12:30')];
    assert.equal(evaluate(ls, [p('MAX_3H_CONSECUTIVAS')]).findings.length, 2);
    assert.equal(evaluate(ls, [p('MAX_3H_CONSECUTIVAS', '{"maxDurationMinutes":240}')]).findings.length, 0);
});
test('intervalos adjacentes não colidem', () => assert.equal(evaluate([l('a', '09:00', '10:00'), l('b', '10:00', '11:00')], [p('ROOM_OVERLAP')]).findings.length, 0));
test('conflitos de turno', () => {
    const ls = [l('a', '09:00', '11:00'), l('b', '10:00', '12:00')];
    assert.equal(evaluate(ls, [p('SHIFT_OVERLAP')]).findings.length, 1);
});
test('salas elegíveis por capacidade, tipo, ocupação', () => {
    const a = l('a', '09:00', '10:00');
    const rooms = [room, { ...room, id: 'small', capacity: 20 }, { ...room, id: 'big', capacity: 50 }, { ...room, id: 'wrong', type: 'Lab', features: [] }];
    assert.deepEqual(suggestions(a, rooms, [a, l('b', '09:30', '10:30')]).map(r => r.id), ['big']);
});
test('aula sem necessidade de sala', () => assert.equal(evaluate([l('a', '09:00', '10:00', { requirement: 'Não necessita de sala', room: null, roomId: null })], [p('MISSING_ROOM')]).findings.length, 0));
test('docente atribuído a turnos diferentes não pode ter aulas simultâneas', () => {
    const a = l('a', '09:00', '10:00', { shiftId: 's1', teacherName: 'Ana Costa' });
    const b = l('b', '09:30', '10:30', { shiftId: 's2', teacherName: 'ana costa' });
    const result = evaluate([a, b], [p('TEACHER_OVERLAP')]);
    assert.equal(result.findings.length, 1);
    assert.equal(result.findings[0].code, 'TEACHER_OVERLAP');
    assert.equal(result.metrics[0].evaluated, 2);
    assert.equal(result.metrics[0].violations, 2);
    assert.equal(result.metrics[0].rate, 100);
});
test('sem docente atribuído, conflitos de docentes não são presumidos', () => {
    const result = evaluate([l('a', '09:00', '10:00'), l('b', '09:30', '10:30', { shiftId: 's2' })], [p('TEACHER_OVERLAP')]);
    assert.equal(result.findings.length, 0);
    assert.equal(result.metrics[0].rate, null);
});
test('regra desligada e gravidade configurável', () => {
    const a = l('a', '09:00', '13:00');
    assert.equal(evaluate([a], [{ ...p('MAX_3H_CONSECUTIVAS'), isActive: false }]).findings.length, 0);
    assert.equal(evaluate([a], [{ ...p('MAX_3H_CONSECUTIVAS'), severity: 'AVISO' }]).findings[0].severity, 'AVISO');
});
test('turmas em conflito em turnos diferentes', () => {
    const a = l('a', '09:00', '11:00', { groups: 'G1, G2' }), b = l('b', '10:00', '12:00', { shiftId: 's2', groups: 'G2' });
    assert.equal(evaluate([a, b], [p('GROUP_OVERLAP')]).metrics[0].violations, 2);
});
test('não inventar equivalência do Lab ISTA', () => {
    const a = l('a', '09:00', '10:00', { requirement: 'Lab ISTA' });
    assert.equal(evaluate([a], [p('ROOM_TYPE')]).metrics[0].rate, null);
    assert.deepEqual(suggestions(a, [room], [a]), []);
});
test('sala de origem não identificada não é ausência confirmada', () => {
    const a = l('a', '09:00', '10:00', { sourceRoom: '0S08', roomId: null, room: null });
    assert.equal(evaluate([a], [p('MISSING_ROOM')]).metrics[0].rate, null);
});
test('cenários analisados isoladamente e ausência de mutação de entrada', () => {
    const a = l('a', '09:00', '10:00'), b = l('b', '09:00', '10:00', { shiftId: 'outro' });
    const policy = [p('SHIFT_OVERLAP')];
    assert.equal(evaluate([a, b], policy).findings.length, 0);
    assert.equal(evaluate([a, { ...b, shiftId: 's' }], policy).findings.length, 1);
    assert.equal(b.shiftId, 'outro');
});
test('mover aula para sábado conserva duração e valida bloco', async () => {
    const { moveOccurrence } = await import('../src/domain/scheduling/engine.ts');
    const a = l('a', '09:00', '10:30');
    const m = moveOccurrence(a, '2022-10-08', '14:30');
    assert.equal(m.startTime.getUTCDay(), 6);
    assert.equal(m.endTime.toISOString(), '2022-10-08T16:00:00.000Z');
    assert.throws(() => moveOccurrence(a, '2022-10-08', '14:15'));
    assert.throws(() => moveOccurrence(a, '2022-02-31', '14:30'));
    assert.throws(() => moveOccurrence(a, '2022-10-08', '23:30'));
});
test('desdobrar ocorrência no mesmo bloco ou outro dia conserva inscritos', async () => {
    const { splitOccurrence } = await import('../src/domain/scheduling/engine.ts');
    const a = l('a', '09:00', '10:30', { enrolled: 81 });
    const same = splitOccurrence(a, 40, '', '', true);
    assert.equal(same.first + same.second, 81);
    assert.equal(+same.startTime, +a.startTime);
    const moved = splitOccurrence(a, 40, '2022-10-08', '14:00', false);
    assert.equal(moved.endTime.toISOString(), '2022-10-08T15:30:00.000Z');
    assert.equal(a.enrolled, 81);
});
test('grupos irmãos não colidem; turma inteira continua a colidir', async () => {
    const { partitionGroups } = await import('../src/domain/scheduling/engine.ts');
    const a = l('a', '09:00', '10:30', { shiftId: 'a', groups: partitionGroups('G1', 'split', 'a') });
    const b = l('b', '09:00', '10:30', { shiftId: 'b', groups: partitionGroups('G1', 'split', 'b') });
    const parent = l('c', '09:00', '10:30', { shiftId: 'c', groups: 'G1' });
    assert.equal(evaluate([a, b], [p('GROUP_OVERLAP')]).findings.length, 0);
    assert.equal(evaluate([a, b, parent], [p('GROUP_OVERLAP')]).findings.length, 2);
});
test('duração consecutiva inclui turma original e subgrupo', async () => {
    const { partitionGroups } = await import('../src/domain/scheduling/engine.ts');
    const a = l('a', '08:00', '10:00', { groups: 'G1' });
    const b = l('b', '10:00', '12:00', { groups: partitionGroups('G1', 'split', 'a') });
    assert.equal(evaluate([a, b], [p('MAX_3H_CONSECUTIVAS')]).metrics[0].violations, 2);
});
test('feriados nacionais fixos, móveis e Santo António; sem Carnaval ou feriados regionais', async () => {
    const { nationalAndLisbonHolidays } = await import('../src/domain/scheduling/engine.ts');
    const h = nationalAndLisbonHolidays(2027);
    for (const d of ['01-01', '03-26', '03-28', '04-25', '05-01', '05-27', '06-10', '06-13', '08-15', '10-05', '11-01', '12-01', '12-08', '12-25'])
        assert.ok(h.has('2027-' + d), d);
    assert.equal(h.size, 14);
    assert.ok(!h.has('2027-02-09'));
    assert.ok(!h.has('2027-06-24'));
});
test('alteração manual: feriado, domingo e sábado depois das 18:30 são bloqueados', async () => {
    const { moveOccurrence } = await import('../src/domain/scheduling/engine.ts');
    const a = l('a', '09:00', '10:30');
    for (const day of ['2027-03-26', '2027-05-27', '2026-06-13', '2026-12-13', '2026-12-08'])
        assert.throws(() => moveOccurrence(a, day, '14:00'));
    assert.throws(() => moveOccurrence(a, '2026-12-12', '17:30'), /18:30/);
    assert.equal(moveOccurrence(a, '2026-12-12', '17:00').endTime.toISOString(), '2026-12-12T18:30:00.000Z');
});
test('desdobramento em feriado ou domingo é bloqueado', async () => {
    const { splitOccurrence } = await import('../src/domain/scheduling/engine.ts');
    assert.throws(() => splitOccurrence(l('a', '09:00', '10:30'), 15, '2026-12-25', '14:00', false));
    assert.throws(() => splitOccurrence(l('a', '09:00', '10:30'), 15, '2026-12-13', '14:00', false));
});
test('auditoria identifica calendário mesmo sem regra configurada', () => {
    const a = l('a', '09:00', '10:00', { startTime: new Date('2026-12-08T09:00Z'), endTime: new Date('2026-12-08T10:00Z') });
    const e = evaluate([a], []);
    assert.equal(e.findings[0].code, 'CAMPUS_CALENDAR');
    assert.equal(e.findings[0].severity, 'ERRO');
});
