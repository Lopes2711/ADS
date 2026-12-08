'use server';

import { prisma } from '@/lib/prisma';
import { evaluateScheduleRules, loadLessonRecords, loadRuleConfigs } from '@/lib/ruleEngine';
import { getMainSchedule, loadRoomRecords } from '@/lib/scheduleData';
import { evaluateLessons } from '@/lib/timetable/engine';
import { applySuggestions, suggestRooms } from '@/lib/timetable/roomAllocation';
import { simulateChanges, type Change, type SimulationResult } from '@/lib/timetable/scenario';
import { seedDatabase } from '@/lib/seed';
import { readFile } from 'node:fs/promises';
import { importFromCsv, type ImportSummary } from '@/lib/importer/persist';
import { HORARIO_FILE, SALAS_FILE, dataPath } from '@/lib/importer/paths';
import { revalidatePath } from 'next/cache';

/**
 * Ação para semear a base de dados com o cenário de teste inicial
 */
export async function seedDataAction(): Promise<void> {
  await seedDatabase();
  revalidatePath('/');
  revalidatePath('/horarios');
  revalidatePath('/regras');
  revalidatePath('/alocacao');
  revalidatePath('/mudancas');
  revalidatePath('/importar');
}

/** Atualiza as opções de uma regra sem expor a estrutura técnica dos parâmetros. */
export async function updateRuleAction(
  ruleId: string,
  input: { isActive: boolean; parameters: string },
): Promise<{ ok: true } | { error: string }> {

  const rule = await prisma.rule.findUnique({ where: { id: ruleId }, select: { code: true } });
  if (!rule) return { error: 'Não foi possível encontrar esta regra.' };

  let received: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(input.parameters || '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
    received = parsed as Record<string, unknown>;
  } catch {
    return { error: 'Não foi possível guardar as definições. Verifica os valores introduzidos.' };
  }

  const numeric = (key: string, fallback: number) => {
    const value = received[key];
    return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  };
  let parameters: Record<string, unknown> = {};

  if (rule.code === 'SCHEDULE_WINDOW') {
    const minStartMinutes = numeric('minStartMinutes', 480);
    const maxEndMinutes = numeric('maxEndMinutes', 1380);
    const allowedWeekdays = Array.isArray(received.allowedWeekdays)
      ? received.allowedWeekdays.filter((day): day is number => typeof day === 'number' && Number.isInteger(day) && day >= 1 && day <= 7)
      : [1, 2, 3, 4, 5, 6];
    if (minStartMinutes < 0 || minStartMinutes > 1439 || maxEndMinutes < 1 || maxEndMinutes > 1439 || minStartMinutes >= maxEndMinutes || allowedWeekdays.length === 0) {
      return { error: 'Define pelo menos um dia e um intervalo horário válido.' };
    }
    parameters = { minStartMinutes, maxEndMinutes, allowedWeekdays: [...new Set(allowedWeekdays)] };
  } else if (rule.code === 'MAX_3H_CONSECUTIVAS') {
    const maxDurationMinutes = numeric('maxDurationMinutes', 180);
    const maxGapMinutes = numeric('maxGapMinutes', 0);
    if (maxDurationMinutes < 30 || maxDurationMinutes > 600 || maxGapMinutes < 0 || maxGapMinutes > 120) {
      return { error: 'Define uma duração entre 30 minutos e 10 horas e uma pausa entre 0 e 120 minutos.' };
    }
    parameters = { maxDurationMinutes, maxGapMinutes };
  } else if (rule.code === 'ROOM_CAPACITY') {
    const tolerancePercent = numeric('tolerancePercent', 0);
    if (tolerancePercent < 0 || tolerancePercent > 50) return { error: 'A margem de tolerância deve estar entre 0% e 50%.' };
    parameters = { tolerancePercent };
  }

  await prisma.rule.update({
    where: { id: ruleId },
    data: { isActive: input.isActive, parameters: JSON.stringify(parameters) },
  });
  await evaluateScheduleRules();
  for (const path of ['/', '/regras', '/horarios', '/alocacao']) revalidatePath(path);
  return { ok: true };
}

/**
 * Importa os ficheiros de exemplo versionados na pasta `data/`.
 */
export async function importSampleDataAction(): Promise<{ summary?: ImportSummary; error?: string }> {
  try {
    const [horario, salas] = await Promise.all([readFile(dataPath(HORARIO_FILE), 'utf8'), readFile(dataPath(SALAS_FILE), 'utf8')]);
    const summary = await importFromCsv(horario, salas, `Horário de exemplo (${HORARIO_FILE})`);
    for (const path of ['/', '/horarios', '/regras', '/alocacao', '/mudancas', '/importar']) revalidatePath(path);
    return { summary };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Falha na importação.' };
  }
}

/**
 * Requisito 2: transforma os CSV (horário + catálogo de salas) no modelo de dados.
 */
export async function importCsvAction(
  _prev: { summary?: ImportSummary; error?: string } | null,
  formData: FormData,
): Promise<{ summary?: ImportSummary; error?: string }> {
  const horario = formData.get('horario');
  const salas = formData.get('salas');
  if (!(horario instanceof File) || !(salas instanceof File) || horario.size === 0 || salas.size === 0) {
    return { error: 'Seleciona os dois ficheiros CSV (horário e catálogo de salas).' };
  }
  try {
    const summary = await importFromCsv(await horario.text(), await salas.text(), `Horário importado (${horario.name})`);
    for (const path of ['/', '/horarios', '/regras', '/alocacao', '/mudancas', '/importar']) revalidatePath(path);
    return { summary };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Falha na importação.' };
  }
}

// ---------------------------------------------------------------------------
// Requisito 4 — Sugestão de salas
// ---------------------------------------------------------------------------

export type RoomMode = 'unassigned' | 'all';

export interface RoomSuggestionRow {
  lessonId: string;
  shiftId: string;
  label: string;
  when: string;
  enrolled: number;
  requested: string | null;
  current: string | null;
  suggested: string | null;
  capacity: number | null;
  status: 'OK' | 'SEM_SALA';
  reason?: string;
}

export interface RoomSuggestionResult {
  total: number;
  placed: number;
  unplaced: number;
  penaltyBefore: number;
  penaltyAfter: number;
  rows: RoomSuggestionRow[]; // só as primeiras (a tabela é um exemplo)
}

const pad = (n: number) => String(n).padStart(2, '0');
const fmtWhen = (a: number, b: number) => {
  const s = new Date(a), e = new Date(b);
  return `${pad(s.getDate())}/${pad(s.getMonth() + 1)} ${pad(s.getHours())}:${pad(s.getMinutes())}-${pad(e.getHours())}:${pad(e.getMinutes())}`;
};

async function computeRoomSuggestions(mode: RoomMode) {
  const schedule = await getMainSchedule();
  if (!schedule) throw new Error('Não existe horário. Importa os CSV primeiro.');
  const [lessons, rooms, configs] = await Promise.all([
    loadLessonRecords(schedule.id), loadRoomRecords(), loadRuleConfigs(),
  ]);
  const suggestions = suggestRooms(lessons, rooms, { mode });
  return { schedule, lessons, rooms, configs, suggestions };
}

export async function suggestRoomsAction(mode: RoomMode): Promise<RoomSuggestionResult> {
  const { lessons, rooms, configs, suggestions } = await computeRoomSuggestions(mode);
  const byId = new Map(lessons.map((l) => [l.id, l]));
  const before = evaluateLessons(lessons, configs);
  const after = evaluateLessons(applySuggestions(lessons, suggestions, rooms), configs);
  const displaySuggestions = [...suggestions].sort((a, b) => Number(a.status !== 'SEM_SALA') - Number(b.status !== 'SEM_SALA'));
  return {
    total: suggestions.length,
    placed: suggestions.filter((s) => s.status === 'OK').length,
    unplaced: suggestions.filter((s) => s.status === 'SEM_SALA').length,
    penaltyBefore: before.penalty,
    penaltyAfter: after.penalty,
    rows: displaySuggestions.slice(0, 150).map((s) => {
      const l = byId.get(s.lessonId)!;
      return {
        lessonId: l.id, shiftId: l.shiftId, label: `${l.courseAcronym} — ${l.shiftName}`, when: fmtWhen(l.start, l.end), enrolled: l.enrolled,
        requested: l.requestedFeature, current: l.roomName, suggested: s.roomName, capacity: s.capacity, status: s.status, reason: s.reason,
      };
    }),
  };
}

export async function applyRoomSuggestionsAction(mode: RoomMode): Promise<{ updated: number; cleared: number }> {
  const { suggestions } = await computeRoomSuggestions(mode);
  const byRoom = new Map<string, string[]>();
  const clear: string[] = [];
  for (const s of suggestions) {
    if (s.roomId) byRoom.set(s.roomId, [...(byRoom.get(s.roomId) ?? []), s.lessonId]);
    else if (s.previousRoomId) clear.push(s.lessonId);
  }
  const ops = [...byRoom.entries()].map(([roomId, ids]) => prisma.lesson.updateMany({ where: { id: { in: ids } }, data: { roomId } }));
  if (clear.length) ops.push(prisma.lesson.updateMany({ where: { id: { in: clear } }, data: { roomId: null } }));
  await prisma.$transaction(ops);
  await evaluateScheduleRules();
  for (const path of ['/', '/horarios', '/regras', '/alocacao', '/mudancas']) revalidatePath(path);
  return { updated: [...byRoom.values()].reduce((n, ids) => n + ids.length, 0), cleared: clear.length };
}

// ---------------------------------------------------------------------------
// Requisito 8 — Mudanças ad hoc, impacto e cenários
// ---------------------------------------------------------------------------
type ChangeInput = Change;

/** Docentes novos chegam como "new:<nome>" e só são criados ao guardar o cenário. */
async function resolveProfessorNames(changes: ChangeInput[]): Promise<ChangeInput[]> {
  const ids = changes.flatMap((c) => (c.kind === 'changeProfessor' && c.professorId && !c.professorId.startsWith('new:') ? [c.professorId] : []));
  const known = new Map((await prisma.professor.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })).map((p) => [p.id, p.name]));
  return changes.map((c) => {
    if (c.kind !== 'changeProfessor' || !c.professorId) return c;
    if (c.professorId.startsWith('new:')) return { ...c, professorName: c.professorId.slice(4) };
    return { ...c, professorName: known.get(c.professorId) ?? c.professorName };
  });
}

export async function simulateChangesAction(changes: ChangeInput[]): Promise<Pick<SimulationResult, 'impacts' | 'baseTotals' | 'finalTotals'>> {
  if (changes.length === 0) throw new Error('Adiciona pelo menos uma mudança.');
  const schedule = await getMainSchedule();
  if (!schedule) throw new Error('Não existe horário. Importa os CSV primeiro.');
  const [base, configs, rooms, resolved] = await Promise.all([
    loadLessonRecords(schedule.id), loadRuleConfigs(), loadRoomRecords(), resolveProfessorNames(changes),
  ]);
  const { impacts, baseTotals, finalTotals } = simulateChanges(base, resolved, configs, rooms);
  return { impacts, baseTotals, finalTotals };
}

/** Guarda as mudanças como um novo horário (cenário), sem alterar o horário principal. */
export async function createScenarioAction(name: string, changes: ChangeInput[]): Promise<{ scheduleId: string; penalty: number; violations: number }> {
  const schedule = await getMainSchedule();
  if (!schedule) throw new Error('Não existe horário. Importa os CSV primeiro.');
  const [base, configs, rooms, resolved] = await Promise.all([
    loadLessonRecords(schedule.id), loadRuleConfigs(), loadRoomRecords(), resolveProfessorNames(changes),
  ]);
  const { final } = simulateChanges(base, resolved, configs, rooms);

  // Docentes novos
  const professorIds = new Map<string, string>();
  for (const l of final.lessons) {
    if (l.professorId?.startsWith('new:') && !professorIds.has(l.professorId)) {
      const pname = l.professorId.slice(4);
      const email = `${pname.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '')}@docente.local`;
      const p = await prisma.professor.upsert({ where: { email }, update: {}, create: { name: pname, email } });
      professorIds.set(l.professorId, p.id);
    }
  }

  const scenario = await prisma.schedule.create({ data: { name: name.trim() || `Cenário ${new Date().toLocaleString('pt-PT')}`, isMain: false } });

  // Turnos criados por desdobramentos
  const shiftIds = new Map<string, string>();
  for (const s of final.newShifts) {
    const created = await prisma.shift.create({
      data: {
        name: s.name, type: s.shiftType, enrolledStudents: s.enrolled, roomTypeReq: s.requestedFeature, needsRoom: s.needsRoom,
        classGroup: s.classGroup, courseId: s.courseId, parentShiftId: s.parentShiftId,
      },
    });
    shiftIds.set(s.id, created.id);
  }

  const rows = final.lessons.map((l) => ({
    date: new Date(new Date(l.start).getFullYear(), new Date(l.start).getMonth(), new Date(l.start).getDate()),
    startTime: new Date(l.start),
    endTime: new Date(l.end),
    scheduleId: scenario.id,
    shiftId: shiftIds.get(l.shiftId) ?? l.shiftId,
    roomId: l.roomId,
    professorId: l.professorId ? (professorIds.get(l.professorId) ?? l.professorId) : null,
  }));
  for (let i = 0; i < rows.length; i += 1000) await prisma.lesson.createMany({ data: rows.slice(i, i + 1000) });

  const result = await evaluateScheduleRules(scenario.id);
  revalidatePath('/mudancas');
  return { scheduleId: scenario.id, penalty: result.penalty, violations: result.totalViolations };
}
