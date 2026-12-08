// Testes do cálculo AHP usado para os pesos da alocação de salas.
import assert from 'node:assert/strict';
import { calculateAHP, DEFAULT_AHP_COMPARISONS, isSaatyValue } from '../src/lib/timetable/ahp';
import { calculateSoftRuleAHP, DEFAULT_SOFT_RULE_COMPARISONS, toSoftRuleIntegerWeights } from '../src/lib/timetable/softRuleWeights';
import { RULES } from '../src/lib/timetable/rules';
import { DEFAULT_WEIGHTS } from '../src/lib/timetable/roomAllocation';

const result = calculateAHP(DEFAULT_AHP_COMPARISONS);
assert.ok(Math.abs(result.weights.waste + result.weights.extraFeatures + result.weights.stability - 1) < 1e-10);
assert.ok(result.consistencyRatio < 0.1);
assert.ok(result.weights.waste > result.weights.stability);
assert.ok(result.weights.stability > result.weights.extraFeatures);
assert.ok(isSaatyValue(1 / 3));
assert.ok(!isSaatyValue(1.7));
console.log('✔ AHP: prioridades normalizadas, ordem esperada e razão de consistência aceitável');
console.log({ weights: result.weights, consistencyRatio: result.consistencyRatio });


const soft = calculateSoftRuleAHP(DEFAULT_SOFT_RULE_COMPARISONS);
const softWeights = toSoftRuleIntegerWeights(soft.weights);
assert.ok(Math.abs(soft.priorityVector.reduce((sum, value) => sum + value, 0) - 1) < 1e-10);
assert.ok(soft.consistencyRatio <= 0.1);
assert.deepEqual(softWeights, { TURMA_OVERLAP: 2, ROOM_TYPE: 4, MISSING_ROOM: 2 });
console.log('✔ AHP: pesos das regras suaves normalizados, consistência aceitável e escala inteira 2/4/2');
console.log({ softWeights, softConsistencyRatio: soft.consistencyRatio });

const ruleWeights = new Map(RULES.map((rule) => [rule.code, rule.defaultWeight]));
assert.equal(ruleWeights.get('TURMA_OVERLAP'), softWeights.TURMA_OVERLAP);
assert.equal(ruleWeights.get('ROOM_TYPE'), softWeights.ROOM_TYPE);
assert.equal(ruleWeights.get('MISSING_ROOM'), softWeights.MISSING_ROOM);
assert.ok(Math.abs(DEFAULT_WEIGHTS.waste - result.weights.waste) < 1e-12);
assert.ok(Math.abs(DEFAULT_WEIGHTS.extraFeatures - result.weights.extraFeatures) < 1e-12);
assert.ok(Math.abs(DEFAULT_WEIGHTS.stability - result.weights.stability) < 1e-12);
console.log('✔ Os pesos AHP calculados são os pesos fixos utilizados pelas regras e pela alocação.');


const inconsistent = calculateAHP({ wasteVsExtra: 9, wasteVsStability: 1 / 9, extraVsStability: 9 });
assert.ok(inconsistent.consistencyRatio > 0.1);
console.log('✔ AHP: matriz contraditória identificada pelo teste de consistência');
