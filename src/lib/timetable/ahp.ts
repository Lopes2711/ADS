/**
 * Analytic Hierarchy Process (AHP) para matrizes de três critérios.
 * As comparações são recíprocas e usam a escala fundamental de Saaty (1 a 9).
 */
export interface AHPComparisons {
  /** Importância relativa do desperdício face às características extra. */
  wasteVsExtra: number;
  /** Importância relativa do desperdício face à estabilidade. */
  wasteVsStability: number;
  /** Importância relativa das características extra face à estabilidade. */
  extraVsStability: number;
}

export interface AHPMatrixResult {
  matrix: number[][];
  priorityVector: [number, number, number];
  lambdaMax: number;
  consistencyIndex: number;
  consistencyRatio: number;
}

export interface AHPResult extends AHPMatrixResult {
  comparisons: AHPComparisons;
  weights: { waste: number; extraFeatures: number; stability: number };
}

export const DEFAULT_AHP_COMPARISONS: AHPComparisons = {
  wasteVsExtra: 3,
  wasteVsStability: 2,
  extraVsStability: 0.5,
};

/** Valores admitidos na escala de Saaty e respetivos recíprocos. */
export const SAATY_VALUES = [
  1 / 9, 1 / 8, 1 / 7, 1 / 6, 1 / 5, 1 / 4, 1 / 3, 1 / 2,
  1, 2, 3, 4, 5, 6, 7, 8, 9,
] as const;

export function isSaatyValue(value: number): boolean {
  return Number.isFinite(value) && SAATY_VALUES.some((candidate) => Math.abs(candidate - value) < 1e-9);
}

function normalize(values: number[]): number[] {
  const sum = values.reduce((total, value) => total + value, 0);
  return values.map((value) => value / sum);
}

/** Calcula o vetor próprio principal, CI e CR de uma matriz recíproca 3x3. */
export function calculateAHPMatrix(matrix: number[][]): AHPMatrixResult {
  if (matrix.length !== 3 || matrix.some((row) => row.length !== 3 || row.some((value) => !Number.isFinite(value) || value <= 0))) {
    throw new Error('A matriz AHP tem de ser uma matriz 3x3 de valores positivos.');
  }

  let weights = [1 / 3, 1 / 3, 1 / 3];
  for (let iteration = 0; iteration < 1_000; iteration++) {
    const multiplied = matrix.map((row) => row.reduce((sum, value, index) => sum + value * weights[index], 0));
    const next = normalize(multiplied);
    const difference = Math.max(...next.map((value, index) => Math.abs(value - weights[index])));
    weights = next;
    if (difference < 1e-13) break;
  }

  const multiplied = matrix.map((row) => row.reduce((sum, value, index) => sum + value * weights[index], 0));
  const lambdaMax = multiplied.reduce((sum, value, index) => sum + value / weights[index], 0) / 3;
  const consistencyIndex = Math.max(0, (lambdaMax - 3) / 2);
  // Índice aleatório de Saaty para matrizes de ordem 3.
  const consistencyRatio = consistencyIndex / 0.58;

  return {
    matrix,
    priorityVector: [weights[0], weights[1], weights[2]],
    lambdaMax,
    consistencyIndex,
    consistencyRatio,
  };
}

/** Calcula as prioridades AHP dos critérios da sugestão de salas. */
export function calculateAHP(comparisons: AHPComparisons): AHPResult {
  const { wasteVsExtra, wasteVsStability, extraVsStability } = comparisons;
  if (![wasteVsExtra, wasteVsStability, extraVsStability].every(isSaatyValue)) {
    throw new Error('As comparações têm de usar valores da escala de Saaty (1/9 a 9).');
  }

  const result = calculateAHPMatrix([
    [1, wasteVsExtra, wasteVsStability],
    [1 / wasteVsExtra, 1, extraVsStability],
    [1 / wasteVsStability, 1 / extraVsStability, 1],
  ]);

  return {
    ...result,
    comparisons: { ...comparisons },
    weights: { waste: result.priorityVector[0], extraFeatures: result.priorityVector[1], stability: result.priorityVector[2] },
  };
}
