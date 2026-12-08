/**
 * Modelo em memória usado pelo motor de regras. É independente da base de dados
 * (Prisma): o motor recebe `LessonRecord[]` e devolve violações. Assim é rápido,
 * testável e as regras podem evoluir sem tocar na persistência.
 */
export interface LessonRecord {
  id: string;
  courseId: string;
  courseAcronym: string;
  shiftId: string;
  shiftName: string;
  classGroup: string | null; // Turma
  shiftType?: string | null; // T, TP, PL...
  parentShiftId?: string | null; // turno de origem, se este turno resultou de um desdobramento
  enrolled: number;
  requestedFeature: string | null; // característica de sala pedida
  needsRoom: boolean;
  roomId: string | null;
  roomName: string | null;
  roomCapacity: number | null;
  roomType: string | null;
  roomFeatures: string[];
  professorId: string | null;
  professorName: string | null;
  start: number; // epoch ms
  end: number; // epoch ms
  dayKey: number; // yyyymmdd (data local da aula)
}

export type Severity = 'ERRO' | 'AVISO';

export interface RuleViolation {
  lessonId: string;
  relatedLessonId?: string;
  description: string;
}

/** Configuração de uma regra, tal como guardada na tabela Rule. */
export interface RuleConfig {
  code: string;
  isActive: boolean;
  severity: Severity;
  weight: number;
  params: Record<string, unknown>;
}

export interface RuleDefinition {
  code: string;
  name: string;
  description: string;
  defaultSeverity: Severity;
  defaultWeight: number;
  defaultParams: Record<string, unknown>;
  evaluate(lessons: LessonRecord[], params: Record<string, unknown>): RuleViolation[];
}

export interface EvaluatedViolation extends RuleViolation {
  ruleCode: string;
  severity: Severity;
  weight: number;
}

export interface EvaluationReport {
  totalLessons: number;
  violations: EvaluatedViolation[];
  errorsCount: number;
  warningsCount: number;
  /** Penalização das restrições obrigatórias (ERRO), sem normalização. */
  hardPenalty: number;
  /** Penalização bruta das preferências (AVISO), antes da normalização. */
  softPenalty: number;
  /** Objetivo lexicográfico: qualquer unidade de penalização hard prevalece sobre todas as soft. */
  penalty: number;
  byRule: Record<string, { count: number; penalty: number }>;
}

/** Sala disponível para alocação (Requisito 4). */
export interface RoomRecord {
  id: string;
  name: string;
  building: string | null;
  capacity: number;
  capacityExam: number;
  type: string;
  features: string[];
}
