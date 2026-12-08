import { findOverlaps, formatDuration, formatSlot } from './overlaps';
import type { LessonRecord, RuleDefinition, RuleViolation } from './types';

const label = (l: LessonRecord) => `${l.courseAcronym} (${l.shiftName})`;

const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

/**
 * REGISTO DE REGRAS — ponto único de evolução (Requisito 2).
 * Para acrescentar uma regra nova basta acrescentar um objeto a esta lista;
 * a tabela Rule é criada/atualizada automaticamente (ensureDefaultRules) e
 * parâmetros, pesos, severidade e ativação passam a ser editáveis na BD.
 */
export const RULES: RuleDefinition[] = [
  {
    code: 'MAX_3H_CONSECUTIVAS',
    name: 'Duração máxima de aulas seguidas da mesma UC',
    description:
      'Aulas seguidas da mesma UC, para a mesma turma e no mesmo dia, não podem ter duração total superior ao limite (por omissão 3 horas).',
    defaultSeverity: 'ERRO',
    defaultWeight: 5,
    defaultParams: { maxDurationMinutes: 180, maxGapMinutes: 0 },
    evaluate(lessons, params) {
      const max = num(params.maxDurationMinutes, 180);
      const maxGap = num(params.maxGapMinutes, 0) * 60_000;
      const groups = new Map<string, LessonRecord[]>();
      for (const l of lessons) {
        const key = `${l.courseId}|${l.classGroup ?? l.shiftId}|${l.dayKey}`;
        const g = groups.get(key);
        if (g) g.push(l); else groups.set(key, [l]);
      }
      const out: RuleViolation[] = [];
      for (const g of groups.values()) {
        g.sort((a, b) => a.start - b.start);
        // Partes de um mesmo desdobramento decorrem em paralelo para estudantes diferentes: contam uma só vez
        const seenSplit = new Set<string>();
        const group = g.filter((l) => {
          if (!l.parentShiftId) return true;
          const k = `${l.parentShiftId}|${l.start}|${l.end}`;
          if (seenSplit.has(k)) return false;
          seenSplit.add(k);
          return true;
        });
        let chain: LessonRecord[] = [];
        let chainEnd = 0;
        let total = 0;
        const flush = () => {
          if (chain.length > 0 && total / 60_000 > max) {
            const first = chain[0];
            const last = chain[chain.length - 1];
            out.push({
              lessonId: last.id,
              relatedLessonId: chain.length > 1 ? first.id : undefined,
              description: `${first.courseAcronym}${first.classGroup ? ` / ${first.classGroup}` : ''}: ${chain.length} aula(s) seguida(s) com duração total de ${formatDuration(total / 60_000)}, acima do limite de ${formatDuration(max)}.`,
            });
          }
        };
        for (const l of group) {
          if (chain.length > 0 && l.start - chainEnd <= maxGap) {
            chain.push(l);
            chainEnd = Math.max(chainEnd, l.end);
            total += l.end - l.start;
          } else {
            flush();
            chain = [l];
            chainEnd = l.end;
            total = l.end - l.start;
          }
        }
        flush();
      }
      return out;
    },
  },
  {
    code: 'PROFESSOR_OVERLAP',
    name: 'Sem sobreposição de docentes',
    description: 'Um docente não pode lecionar duas aulas no mesmo intervalo de tempo.',
    defaultSeverity: 'ERRO',
    defaultWeight: 10,
    defaultParams: {},
    evaluate: (lessons) =>
      findOverlaps(lessons, (l) => l.professorId).map(([a, b]) => ({
        lessonId: a.id,
        relatedLessonId: b.id,
        description: `O docente ${a.professorName ?? ''} tem aulas em simultâneo: ${label(a)} e ${label(b)} (${formatSlot(a)} / ${formatSlot(b)}).`,
      })),
  },
  {
    code: 'SHIFT_OVERLAP',
    name: 'Sem sobreposição dentro do mesmo turno',
    description: 'Um turno não pode ter duas aulas coincidentes no tempo.',
    defaultSeverity: 'ERRO',
    defaultWeight: 10,
    defaultParams: {},
    evaluate: (lessons) =>
      findOverlaps(lessons, (l) => l.shiftId).map(([a, b]) => ({
        lessonId: a.id,
        relatedLessonId: b.id,
        description: `O turno ${label(a)} tem duas aulas sobrepostas (${formatSlot(a)} / ${formatSlot(b)}).`,
      })),
  },
  {
    code: 'TURMA_OVERLAP',
    name: 'Sem sobreposição entre aulas da mesma turma',
    description: 'Os estudantes de uma turma não devem ter aulas de turnos diferentes em simultâneo.',
    defaultSeverity: 'AVISO',
    defaultWeight: 2,
    defaultParams: {},
    evaluate: (lessons) =>
      findOverlaps(lessons, (l) => l.classGroup)
        .filter(([a, b]) => a.shiftId !== b.shiftId && !(a.parentShiftId && a.parentShiftId === b.parentShiftId))
        .map(([a, b]) => ({
          lessonId: a.id,
          relatedLessonId: b.id,
          description: `A turma ${a.classGroup} tem aulas em simultâneo: ${label(a)} e ${label(b)} (${formatSlot(a)} / ${formatSlot(b)}).`,
        })),
  },
  {
    code: 'ROOM_OVERLAP',
    name: 'Sem sobreposição de salas',
    description: 'Uma sala não pode estar atribuída a duas aulas em simultâneo.',
    defaultSeverity: 'ERRO',
    defaultWeight: 10,
    defaultParams: {},
    evaluate: (lessons) =>
      findOverlaps(lessons, (l) => l.roomId).map(([a, b]) => ({
        lessonId: a.id,
        relatedLessonId: b.id,
        description: `A sala ${a.roomName} está atribuída a ${label(a)} e a ${label(b)} em simultâneo (${formatSlot(a)} / ${formatSlot(b)}).`,
      })),
  },
  {
    code: 'ROOM_CAPACITY',
    name: 'Lotação suficiente da sala',
    description: 'A lotação da sala deve ser igual ou superior ao número de inscritos do turno.',
    defaultSeverity: 'ERRO',
    defaultWeight: 5,
    defaultParams: { tolerancePercent: 0 },
    evaluate(lessons, params) {
      const tol = num(params.tolerancePercent, 0) / 100;
      const out: RuleViolation[] = [];
      for (const l of lessons) {
        if (l.roomId === null || l.roomCapacity === null) continue;
        if (l.roomCapacity * (1 + tol) < l.enrolled) {
          out.push({
            lessonId: l.id,
            description: `A sala ${l.roomName} tem ${l.roomCapacity} lugares para ${l.enrolled} inscritos em ${label(l)}.`,
          });
        }
      }
      return out;
    },
  },
  {
    code: 'ROOM_TYPE',
    name: 'Conformidade do tipo/características da sala',
    description: 'A sala atribuída deve ter a característica pedida para a aula (ex.: laboratório, anfiteatro).',
    defaultSeverity: 'AVISO',
    defaultWeight: 3,
    defaultParams: {},
    evaluate(lessons) {
      const out: RuleViolation[] = [];
      for (const l of lessons) {
        if (l.roomId === null || !l.requestedFeature) continue;
        const req = l.requestedFeature.toLowerCase();
        const ok = l.roomFeatures.some((f) => f.toLowerCase() === req) || l.roomType?.toLowerCase() === req;
        if (!ok) {
          out.push({
            lessonId: l.id,
            description: `${label(l)} pede "${l.requestedFeature}", mas a sala ${l.roomName} não tem essa característica.`,
          });
        }
      }
      return out;
    },
  },
  {
    code: 'MISSING_ROOM',
    name: 'Aula com sala atribuída',
    description: 'Todas as aulas que necessitam de sala devem ter uma sala atribuída.',
    defaultSeverity: 'AVISO',
    defaultWeight: 2,
    defaultParams: {},
    evaluate: (lessons) =>
      lessons
        .filter((l) => l.needsRoom && l.roomId === null)
        .map((l) => ({
          lessonId: l.id,
          description: `${label(l)} ainda não tem sala atribuída (${l.enrolled} inscritos, ${formatSlot(l)}).`,
        })),
  },
];
