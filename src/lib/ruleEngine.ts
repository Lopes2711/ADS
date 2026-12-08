import type { Prisma } from '@prisma/client';
import { prisma } from './prisma';
import { RULES } from './timetable/rules';
import { evaluateLessons } from './timetable/engine';
import type { LessonRecord, RuleConfig, Severity } from './timetable/types';

export interface EvaluationResult {
  totalLessons: number;
  totalViolations: number;
  errorsCount: number;
  warningsCount: number;
  hardPenalty: number;
  softPenalty: number;
  penalty: number;
  byRule: Record<string, { count: number; penalty: number }>;
  violations: {
    lessonId: string;
    courseAcronym: string;
    shiftName: string;
    ruleCode: string;
    description: string;
    severity: Severity;
  }[];
}

/**
 * Garante que todas as regras registadas em `timetable/rules.ts` existem na BD.
 * Atualiza os pesos guardados para os valores fixos definidos no catálogo.
 * A ativação, severidade e parâmetros existentes são preservados.
 */
export async function ensureDefaultRules(): Promise<void> {
  const existing = await prisma.rule.findMany({ select: { code: true } });
  const have = new Set(existing.map((r) => r.code));
  const missing = RULES.filter((r) => !have.has(r.code));
  if (missing.length > 0) {
    await prisma.rule.createMany({
      data: missing.map((r) => ({
        code: r.code,
        name: r.name,
        description: r.description,
        isActive: true,
        severity: r.defaultSeverity,
        weight: r.defaultWeight,
        parameters: JSON.stringify(r.defaultParams),
      })),
    });
  }
  await Promise.all(RULES.map((rule) => prisma.rule.updateMany({
    where: { code: rule.code },
    data: { weight: rule.defaultWeight },
  })));
}

function parseParams(raw: string | null): Record<string, unknown> {
  if (!raw) return {};
  try {
    const p = JSON.parse(raw);
    return p && typeof p === 'object' ? p : {};
  } catch {
    return {};
  }
}

export async function loadRuleConfigs(): Promise<RuleConfig[]> {
  const rules = await prisma.rule.findMany();
  return rules.map((r) => ({
    code: r.code,
    isActive: r.isActive,
    severity: r.severity === 'AVISO' ? 'AVISO' : 'ERRO',
    weight: RULES.find((definition) => definition.code === r.code)?.defaultWeight ?? r.weight,
    params: parseParams(r.parameters),
  }));
}

export async function loadLessonRecords(scheduleId: string): Promise<LessonRecord[]> {
  const lessons = await prisma.lesson.findMany({
    where: { scheduleId },
    select: {
      id: true, startTime: true, endTime: true, shiftId: true, roomId: true, professorId: true,
      shift: {
        select: {
          name: true, type: true, parentShiftId: true, enrolledStudents: true, roomTypeReq: true, needsRoom: true, classGroup: true, courseId: true,
          course: { select: { acronym: true } },
        },
      },
      room: { select: { name: true, capacity: true, type: true, features: { select: { name: true } } } },
      professor: { select: { name: true } },
    },
  });

  return lessons.map((l) => ({
    id: l.id,
    courseId: l.shift.courseId,
    courseAcronym: l.shift.course.acronym,
    shiftId: l.shiftId,
    shiftName: l.shift.name,
    classGroup: l.shift.classGroup,
    shiftType: l.shift.type,
    parentShiftId: l.shift.parentShiftId,
    enrolled: l.shift.enrolledStudents,
    requestedFeature: l.shift.roomTypeReq,
    needsRoom: l.shift.needsRoom,
    roomId: l.roomId,
    roomName: l.room?.name ?? null,
    roomCapacity: l.room?.capacity ?? null,
    roomType: l.room?.type ?? null,
    roomFeatures: l.room?.features.map((f) => f.name) ?? [],
    professorId: l.professorId,
    professorName: l.professor?.name ?? null,
    start: l.startTime.getTime(),
    end: l.endTime.getTime(),
    dayKey: l.startTime.getFullYear() * 10000 + (l.startTime.getMonth() + 1) * 100 + l.startTime.getDate(),
  }));
}

/**
 * Motor de validação de regras (Requisitos 2 e 8).
 * Carrega o horário, avalia-o com o motor puro (`timetable/engine`) e grava as
 * violações desse horário. Sem `scheduleId` usa o horário principal.
 */
export async function evaluateScheduleRules(scheduleId?: string): Promise<EvaluationResult> {
  await ensureDefaultRules();

  const schedule = scheduleId
    ? await prisma.schedule.findUnique({ where: { id: scheduleId } })
    : ((await prisma.schedule.findFirst({ where: { isMain: true } })) ?? (await prisma.schedule.findFirst()));

  const empty: EvaluationResult = {
    totalLessons: 0, totalViolations: 0, errorsCount: 0, warningsCount: 0, hardPenalty: 0, softPenalty: 0, penalty: 0, byRule: {}, violations: [],
  };
  if (!schedule) return empty;

  const [lessons, configs] = await Promise.all([loadLessonRecords(schedule.id), loadRuleConfigs()]);
  const report = evaluateLessons(lessons, configs);

  // Substitui apenas as violações DESTE horário (os cenários não se afetam entre si)
  const CHUNK = 1000;
  const ops: Prisma.PrismaPromise<unknown>[] = [prisma.violation.deleteMany({ where: { scheduleId: schedule.id } })];
  for (let i = 0; i < report.violations.length; i += CHUNK) {
    ops.push(
      prisma.violation.createMany({
        data: report.violations.slice(i, i + CHUNK).map((v) => ({
          scheduleId: schedule.id,
          lessonId: v.lessonId,
          relatedLessonId: v.relatedLessonId ?? null,
          ruleCode: v.ruleCode,
          description: v.description,
          severity: v.severity,
        })),
      }),
    );
  }
  await prisma.$transaction(ops);

  const byLesson = new Map(lessons.map((l) => [l.id, l]));
  return {
    ...empty,
    totalLessons: report.totalLessons,
    totalViolations: report.violations.length,
    errorsCount: report.errorsCount,
    warningsCount: report.warningsCount,
    hardPenalty: report.hardPenalty,
    softPenalty: report.softPenalty,
    penalty: report.penalty,
    byRule: report.byRule,
    violations: report.violations.map((v) => {
      const l = byLesson.get(v.lessonId);
      return {
        lessonId: v.lessonId,
        courseAcronym: l?.courseAcronym ?? '',
        shiftName: l?.shiftName ?? '',
        ruleCode: v.ruleCode,
        description: v.description,
        severity: v.severity,
      };
    }),
  };
}
