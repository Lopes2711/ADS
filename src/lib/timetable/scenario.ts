import { evaluateLessons } from './engine';
import { applySuggestions, suggestRooms } from './roomAllocation';
import type { EvaluatedViolation, EvaluationReport, LessonRecord, RoomRecord, RuleConfig } from './types';

/**
 * MUDANÇAS AD HOC E IMPACTO (Requisito 8).
 * As mudanças são aplicadas em memória a uma cópia do horário. Depois de cada
 * mudança o horário é reavaliado, e o impacto é a diferença de violações face ao
 * estado anterior (por regra, introduzidas e resolvidas). O horário real não muda
 * até o utilizador guardar o cenário.
 */
export type Change =
  | { kind: 'splitShift'; shiftId: string; parts?: number; professorForNewParts?: 'same' | 'none'; autoRooms?: boolean }
  | { kind: 'changeProfessor'; shiftId?: string; lessonIds?: string[]; professorId: string | null; professorName: string | null };

export interface ShiftSpec {
  id: string;
  name: string;
  parentShiftId: string;
  enrolled: number;
  courseId: string;
  requestedFeature: string | null;
  needsRoom: boolean;
  classGroup: string | null;
  shiftType: string | null;
}

export interface ScenarioState {
  lessons: LessonRecord[];
  newShifts: ShiftSpec[];
}

export interface Totals { violations: number; errors: number; warnings: number; hardPenalty: number; softPenalty: number; penalty: number }

export interface ChangeImpact {
  change: Change;
  summary: string;
  before: Totals;
  after: Totals;
  penaltyDelta: number;
  deltaByRule: { ruleCode: string; before: number; after: number; delta: number }[];
  introduced: EvaluatedViolation[];
  resolved: EvaluatedViolation[];
}

const totals = (r: EvaluationReport): Totals => ({
  violations: r.violations.length, errors: r.errorsCount, warnings: r.warningsCount,
  hardPenalty: r.hardPenalty, softPenalty: r.softPenalty, penalty: r.penalty,
});

const keyOf = (v: EvaluatedViolation) => `${v.ruleCode}|${v.lessonId}|${v.relatedLessonId ?? ''}`;

export function diffReports(before: EvaluationReport, after: EvaluationReport) {
  const b = new Map(before.violations.map((v) => [keyOf(v), v]));
  const a = new Map(after.violations.map((v) => [keyOf(v), v]));
  const resolved = [...b.entries()].filter(([k]) => !a.has(k)).map(([, v]) => v);
  const introduced = [...a.entries()].filter(([k]) => !b.has(k)).map(([, v]) => v);
  const codes = new Set([...Object.keys(before.byRule), ...Object.keys(after.byRule)]);
  const deltaByRule = [...codes]
    .map((ruleCode) => {
      const x = before.byRule[ruleCode]?.count ?? 0;
      const y = after.byRule[ruleCode]?.count ?? 0;
      return { ruleCode, before: x, after: y, delta: y - x };
    })
    .filter((d) => d.before !== 0 || d.after !== 0);
  return { introduced, resolved, deltaByRule };
}

const partLetter = (i: number) => String.fromCharCode(65 + i);

export function applyChange(state: ScenarioState, change: Change, rooms: RoomRecord[]): { state: ScenarioState; summary: string } {
  if (change.kind === 'changeProfessor') {
    const ids = change.lessonIds ? new Set(change.lessonIds) : null;
    let n = 0;
    const lessons = state.lessons.map((l) => {
      const hit = ids ? ids.has(l.id) : l.shiftId === change.shiftId;
      if (!hit) return l;
      n++;
      return { ...l, professorId: change.professorId, professorName: change.professorName };
    });
    if (n === 0) throw new Error('Nenhuma aula encontrada para a mudança de docente.');
    const first = lessons.find((l) => (ids ? ids.has(l.id) : l.shiftId === change.shiftId))!;
    return {
      state: { ...state, lessons },
      summary: `Docente de ${first.courseAcronym} (${first.shiftName}${n > 1 ? `, ${n} aulas` : ''}) passa para ${change.professorName ?? 'sem docente'}.`,
    };
  }

  // splitShift
  const parts = Math.max(2, Math.min(change.parts ?? 2, 6));
  const original = state.lessons.filter((l) => l.shiftId === change.shiftId);
  if (original.length === 0) throw new Error('Turno não encontrado no horário.');
  const ref = original[0];
  const base = Math.floor(ref.enrolled / parts);
  const extra = ref.enrolled - base * parts;
  const sizes = Array.from({ length: parts }, (_, i) => base + (i < extra ? 1 : 0));
  const specs: ShiftSpec[] = sizes.map((enrolled, i) => ({
    id: `${change.shiftId}#${partLetter(i)}`, name: `${ref.shiftName}-${partLetter(i)}`, parentShiftId: change.shiftId, enrolled,
    courseId: ref.courseId, requestedFeature: ref.requestedFeature, needsRoom: ref.needsRoom, classGroup: ref.classGroup, shiftType: ref.shiftType ?? null,
  }));

  const newLessons: LessonRecord[] = [];
  for (const l of original) {
    specs.forEach((spec, i) => {
      newLessons.push({
        ...l,
        id: i === 0 ? l.id : `${l.id}#${partLetter(i)}`, // a parte A mantém o id (comparação do impacto)
        shiftId: spec.id, shiftName: spec.name, enrolled: spec.enrolled, parentShiftId: change.shiftId,
        // Com alocação automática, libertamos também a sala da primeira parte.
        // Caso contrário, a parte A poderia continuar numa sala demasiado pequena.
        roomId: !change.autoRooms && i === 0 ? l.roomId : null,
        roomName: !change.autoRooms && i === 0 ? l.roomName : null,
        roomCapacity: !change.autoRooms && i === 0 ? l.roomCapacity : null,
        roomType: !change.autoRooms && i === 0 ? l.roomType : null,
        roomFeatures: !change.autoRooms && i === 0 ? l.roomFeatures : [],
        professorId: i === 0 || change.professorForNewParts === 'same' ? l.professorId : null,
        professorName: i === 0 || change.professorForNewParts === 'same' ? l.professorName : null,
      });
    });
  }
  let lessons = [...state.lessons.filter((l) => l.shiftId !== change.shiftId), ...newLessons];

  if (change.autoRooms) {
    const onlyLessonIds = new Set(newLessons.filter((l) => l.roomId === null).map((l) => l.id));
    const suggestions = suggestRooms(lessons, rooms, { mode: 'unassigned', onlyLessonIds });
    lessons = applySuggestions(lessons, suggestions, rooms);
  }
  return {
    state: { lessons, newShifts: [...state.newShifts.filter((s) => s.parentShiftId !== change.shiftId), ...specs] },
    summary: `Desdobrar ${ref.courseAcronym} (${ref.shiftName}, ${ref.enrolled} inscritos) em ${parts} turnos de ${sizes.join('/')} inscritos.`,
  };
}

export interface SimulationResult {
  impacts: ChangeImpact[];
  final: ScenarioState;
  baseTotals: Totals;
  finalTotals: Totals;
}

/** Aplica as mudanças em sequência e calcula o impacto específico de cada uma. */
export function simulateChanges(base: LessonRecord[], changes: Change[], configs: RuleConfig[], rooms: RoomRecord[], maxListed = 25): SimulationResult {
  let state: ScenarioState = { lessons: base, newShifts: [] };
  const baseReport = evaluateLessons(base, configs);
  let prev = baseReport;
  const impacts: ChangeImpact[] = [];

  for (const change of changes) {
    const applied = applyChange(state, change, rooms);
    state = applied.state;
    const next = evaluateLessons(state.lessons, configs);
    const d = diffReports(prev, next);
    impacts.push({
      change, summary: applied.summary, before: totals(prev), after: totals(next), penaltyDelta: next.penalty - prev.penalty,
      deltaByRule: d.deltaByRule, introduced: d.introduced.slice(0, maxListed), resolved: d.resolved.slice(0, maxListed),
    });
    prev = next;
  }
  return { impacts, final: state, baseTotals: totals(baseReport), finalTotals: totals(prev) };
}
