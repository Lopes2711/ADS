import { calculateAHPMatrix, isSaatyValue, type AHPMatrixResult } from './ahp';

export interface SoftRuleComparisons {
  /** Importância relativa da sobreposição de turma face à característica da sala. */
  classConflictVsRoomType: number;
  /** Importância relativa da sobreposição de turma face à ausência de sala. */
  classConflictVsMissingRoom: number;
  /** Importância relativa da característica da sala face à ausência de sala. */
  roomTypeVsMissingRoom: number;
}

export interface SoftRuleAHPResult extends AHPMatrixResult {
  comparisons: SoftRuleComparisons;
  weights: { classConflict: number; roomType: number; missingRoom: number };
}

export const DEFAULT_SOFT_RULE_COMPARISONS: SoftRuleComparisons = {
  classConflictVsRoomType: 0.5,
  classConflictVsMissingRoom: 1,
  roomTypeVsMissingRoom: 2,
};

/**
 * Converte prioridades AHP normalizadas em pesos inteiros para Rule.weight.
 * O fator 8 dá, para a matriz inicial, pesos 2 / 4 / 2.
 */
export const SOFT_RULE_WEIGHT_SCALE = 8;

export function calculateSoftRuleAHP(comparisons: SoftRuleComparisons): SoftRuleAHPResult {
  const values = [comparisons.classConflictVsRoomType, comparisons.classConflictVsMissingRoom, comparisons.roomTypeVsMissingRoom];
  if (!values.every(isSaatyValue)) throw new Error('As comparações têm de usar a escala de Saaty (1/9 a 9).');

  const result = calculateAHPMatrix([
    [1, comparisons.classConflictVsRoomType, comparisons.classConflictVsMissingRoom],
    [1 / comparisons.classConflictVsRoomType, 1, comparisons.roomTypeVsMissingRoom],
    [1 / comparisons.classConflictVsMissingRoom, 1 / comparisons.roomTypeVsMissingRoom, 1],
  ]);

  return {
    ...result,
    comparisons: { ...comparisons },
    weights: {
      classConflict: result.priorityVector[0],
      roomType: result.priorityVector[1],
      missingRoom: result.priorityVector[2],
    },
  };
}

export function toSoftRuleIntegerWeights(weights: SoftRuleAHPResult['weights']) {
  return {
    TURMA_OVERLAP: Math.max(1, Math.round(weights.classConflict * SOFT_RULE_WEIGHT_SCALE)),
    ROOM_TYPE: Math.max(1, Math.round(weights.roomType * SOFT_RULE_WEIGHT_SCALE)),
    MISSING_ROOM: Math.max(1, Math.round(weights.missingRoom * SOFT_RULE_WEIGHT_SCALE)),
  };
}
