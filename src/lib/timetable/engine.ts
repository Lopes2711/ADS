import { RULES } from './rules';
import type { EvaluatedViolation, EvaluationReport, LessonRecord, RuleConfig } from './types';

/** Configuração por omissão de todas as regras registadas. */
export function defaultRuleConfigs(): RuleConfig[] {
  return RULES.map((r) => ({
    code: r.code,
    isActive: true,
    severity: r.defaultSeverity,
    weight: r.defaultWeight,
    params: { ...r.defaultParams },
  }));
}

/**
 * Avalia um horário (lista de aulas) face às regras configuradas.
 * Função pura: não acede à base de dados. Regras sem configuração são ignoradas;
 * configurações de códigos sem avaliador também.
 */
export function evaluateLessons(lessons: LessonRecord[], configs: RuleConfig[]): EvaluationReport {
  const byCode = new Map(RULES.map((r) => [r.code, r]));
  const violations: EvaluatedViolation[] = [];
  const byRule: EvaluationReport['byRule'] = {};

  for (const cfg of configs) {
    const def = byCode.get(cfg.code);
    if (!def || !cfg.isActive) continue;
    const found = def.evaluate(lessons, { ...def.defaultParams, ...cfg.params });
    byRule[cfg.code] = { count: found.length, penalty: found.length * cfg.weight };
    for (const v of found) {
      violations.push({ ...v, ruleCode: cfg.code, severity: cfg.severity, weight: cfg.weight });
    }
  }

  const errors = violations.filter((v) => v.severity === 'ERRO');
  const warnings = violations.filter((v) => v.severity === 'AVISO');
  const hardPenalty = errors.reduce((sum, violation) => sum + violation.weight, 0);
  const softPenalty = warnings.reduce((sum, violation) => sum + violation.weight, 0);

  // Cada regra atual gera, no máximo, n*(n-1)/2 violações (pares) ou n
  // violações (uma por aula). Este limite superior permite normalizar o custo
  // soft para um intervalo [0, 1), garantindo prioridade lexicográfica às hard.
  const n = lessons.length;
  const maxViolationsPerRule = Math.max(n, (n * (n - 1)) / 2);
  const maximumActiveSoftWeight = configs
    .filter((config) => config.isActive && config.severity === 'AVISO')
    .reduce((sum, config) => sum + Math.max(0, config.weight), 0);
  const maximumSoftPenalty = maxViolationsPerRule * maximumActiveSoftWeight;
  const penalty = hardPenalty + softPenalty / (maximumSoftPenalty + 1);

  return {
    totalLessons: lessons.length,
    violations,
    errorsCount: errors.length,
    warningsCount: warnings.length,
    hardPenalty,
    softPenalty,
    penalty,
    byRule,
  };
}
