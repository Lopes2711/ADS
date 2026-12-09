import test from 'node:test';
import assert from 'node:assert/strict';
import { selectSchedulePair } from '../src/domain/scheduling/comparison.ts';

const schedules = [
  { id: 'original', name: 'Horário original' },
  { id: 'generated-a', name: 'Horário gerado A' },
  { id: 'generated-b', name: 'Horário gerado B' }
];

test('comparador escolhe duas versões diferentes por omissão', () => {
  const pair = selectSchedulePair(schedules);
  assert.equal(pair.left.id, 'original');
  assert.equal(pair.right.id, 'generated-a');
});

test('comparador respeita as duas versões explicitamente escolhidas', () => {
  const pair = selectSchedulePair(schedules, 'generated-b', 'original');
  assert.equal(pair.left.id, 'generated-b');
  assert.equal(pair.right.id, 'original');
});

test('comparador seleciona a alternativa quando só um lado foi indicado', () => {
  const pair = selectSchedulePair(schedules, 'generated-b');
  assert.equal(pair.left.id, 'generated-b');
  assert.equal(pair.right.id, 'original');
});

test('comparador não aceita a mesma versão nos dois lados', () => {
  const pair = selectSchedulePair(schedules, 'original', 'original');
  assert.equal(pair.left, null);
  assert.equal(pair.right, null);
  assert.match(pair.error, /duas versões diferentes/);
});

test('comparador reporta IDs antigos em vez de selecionar outra versão silenciosamente', () => {
  const pair = selectSchedulePair(schedules, 'deleted-version', 'original');
  assert.equal(pair.left, null);
  assert.match(pair.error, /horário A já não existe/);
});

test('com zero ou uma versão não inventa um segundo horário', () => {
  assert.deepEqual(selectSchedulePair([]), { left: null, right: null });
  const only = selectSchedulePair([schedules[0]]);
  assert.equal(only.left.id, 'original');
  assert.equal(only.right, null);
});
