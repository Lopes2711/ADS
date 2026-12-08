import type { LessonRecord } from './types';

/**
 * Deteta pares de aulas sobrepostas no tempo que partilham a mesma chave
 * (docente, sala, turno, turma...). Varrimento por ordem de início:
 * O(n log n + nº de conflitos), em vez de comparar todos os pares (O(n²)).
 */
export function findOverlaps(
  lessons: LessonRecord[],
  keyOf: (l: LessonRecord) => string | null,
): [LessonRecord, LessonRecord][] {
  const groups = new Map<string, LessonRecord[]>();
  for (const l of lessons) {
    const key = keyOf(l);
    if (key === null) continue;
    const g = groups.get(key);
    if (g) g.push(l); else groups.set(key, [l]);
  }

  const pairs: [LessonRecord, LessonRecord][] = [];
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    group.sort((a, b) => a.start - b.start || a.end - b.end);
    let active: LessonRecord[] = [];
    for (const cur of group) {
      active = active.filter((a) => a.end > cur.start);
      for (const a of active) pairs.push([a, cur]);
      active.push(cur);
    }
  }
  return pairs;
}

export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, '0')}`;
}

export function formatSlot(l: LessonRecord): string {
  const d = new Date(l.start);
  const e = new Date(l.end);
  if (!Number.isFinite(d.getTime()) || !Number.isFinite(e.getTime())) return 'intervalo temporal inválido';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}-${p(e.getHours())}:${p(e.getMinutes())}`;
}
