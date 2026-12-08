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

  const errorsCount = violations.filter((v) => v.severity === 'ERRO').length;
  return {
    totalLessons: lessons.length,
    violations,
    errorsCount,
    warningsCount: violations.length - errorsCount,
    penalty: violations.reduce((s, v) => s + v.weight, 0),
    byRule,
  };
}
