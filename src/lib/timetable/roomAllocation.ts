import type { LessonRecord, RoomRecord } from './types';
import { calculateAHP, DEFAULT_AHP_COMPARISONS } from './ahp';

/**
 * SUGESTÃO DE SALAS (Requisito 4).
 *
 * Restrições obrigatórias (hard): lotação >= inscritos, sala com a característica
 * pedida (ou tipo equivalente) e sala livre no intervalo da aula.
 * Critérios de qualidade (soft), com pesos fixos derivados por AHP:
 *   - desperdício de lugares: (lotação - inscritos) / lotação
 *   - características a mais: salas muito "especiais" devem ficar para quem precisa
 *   - estabilidade: manter a mesma sala para todas as aulas do mesmo turno
 *
 * Heurística gananciosa "mais restringida primeiro": aulas com menos salas possíveis
 * são alocadas antes; cada aula recebe a sala livre de menor custo.
 */
export interface AllocationWeights {
  waste: number;
  extraFeatures: number;
  stability: number;
}

const defaultAHP = calculateAHP(DEFAULT_AHP_COMPARISONS);
export const DEFAULT_WEIGHTS: AllocationWeights = {
  waste: defaultAHP.weights.waste,
  extraFeatures: defaultAHP.weights.extraFeatures,
  stability: defaultAHP.weights.stability,
};

export interface RoomCandidate {
  roomId: string;
  roomName: string;
  capacity: number;
  cost: number;
}

export interface RoomSuggestion {
  lessonId: string;
  previousRoomId: string | null;
  roomId: string | null;
  roomName: string | null;
  capacity: number | null;
  cost: number | null;
  alternatives: RoomCandidate[];
  status: 'OK' | 'SEM_SALA';
  reason?: string;
}

export interface AllocationOptions {
  /** 'unassigned': só aulas sem sala; 'all': volta a planear todas (ignora as salas atuais). */
  mode: 'unassigned' | 'all';
  /** Restringe a alocação a estas aulas (ex.: aulas criadas por um desdobramento). */
  onlyLessonIds?: Set<string>;
}

type Intervals = Map<number, [number, number][]>; // dayKey -> intervalos

const isFree = (occ: Intervals | undefined, l: LessonRecord) => {
  const list = occ?.get(l.dayKey);
  if (!list) return true;
  for (const [s, e] of list) if (s < l.end && l.start < e) return false;
  return true;
};

const roomMatches = (room: RoomRecord, requested: string | null) => {
  if (!requested) return true;
  const r = requested.toLowerCase();
  return room.features.some((f) => f.toLowerCase() === r) || room.type.toLowerCase() === r;
};

export function suggestRooms(lessons: LessonRecord[], rooms: RoomRecord[], options: AllocationOptions): RoomSuggestion[] {
  const w = DEFAULT_WEIGHTS;
  const toAllocate = lessons.filter(
    (l) => l.needsRoom && (options.mode === 'all' || l.roomId === null) && (!options.onlyLessonIds || options.onlyLessonIds.has(l.id)),
  );
  const allocIds = new Set(toAllocate.map((l) => l.id));

  // Ocupação atual das salas por aulas que NÃO vão ser realocadas
  const occupancy = new Map<string, Intervals>();
  const occupy = (roomId: string, l: LessonRecord) => {
    let byDay = occupancy.get(roomId);
    if (!byDay) occupancy.set(roomId, (byDay = new Map()));
    const list = byDay.get(l.dayKey);
    if (list) list.push([l.start, l.end]); else byDay.set(l.dayKey, [[l.start, l.end]]);
  };
  const shiftRoom = new Map<string, string>(); // estabilidade: sala já usada por cada turno
  for (const l of lessons) {
    if (l.roomId && !allocIds.has(l.id)) {
      occupy(l.roomId, l);
      if (!shiftRoom.has(l.shiftId)) shiftRoom.set(l.shiftId, l.roomId);
    }
  }

  // Salas compatíveis "estaticamente" (lotação + característica), em cache
  const staticCache = new Map<string, RoomRecord[]>();
  const staticCandidates = (l: LessonRecord) => {
    const key = `${l.enrolled}|${l.requestedFeature ?? ''}`;
    let c = staticCache.get(key);
    if (!c) {
      c = rooms.filter((r) => r.capacity >= l.enrolled && roomMatches(r, l.requestedFeature));
      staticCache.set(key, c);
    }
    return c;
  };

  const ordered = toAllocate
    .map((l) => ({ l, n: staticCandidates(l).length }))
    .sort((a, b) => a.n - b.n || b.l.enrolled - a.l.enrolled || a.l.shiftId.localeCompare(b.l.shiftId) || a.l.start - b.l.start);

  const result = new Map<string, RoomSuggestion>();
  for (const { l } of ordered) {
    const candidates: RoomCandidate[] = [];
    for (const r of staticCandidates(l)) {
      if (!isFree(occupancy.get(r.id), l)) continue;
      const waste = (r.capacity - l.enrolled) / r.capacity;
      const extra = Math.max(0, r.features.length - 1) / 6;
      const stable = shiftRoom.get(l.shiftId) === r.id ? 1 : 0;
      candidates.push({ roomId: r.id, roomName: r.name, capacity: r.capacity, cost: w.waste * waste + w.extraFeatures * extra - w.stability * stable });
    }
    candidates.sort((a, b) => a.cost - b.cost);

    if (candidates.length > 0) {
      const best = candidates[0];
      occupy(best.roomId, l);
      if (!shiftRoom.has(l.shiftId)) shiftRoom.set(l.shiftId, best.roomId);
      result.set(l.id, {
        lessonId: l.id, previousRoomId: l.roomId, roomId: best.roomId, roomName: best.roomName, capacity: best.capacity,
        cost: best.cost, alternatives: candidates.slice(1, 4), status: 'OK',
      });
    } else {
      const compatible = staticCandidates(l).length;
      result.set(l.id, {
        lessonId: l.id, previousRoomId: l.roomId, roomId: null, roomName: null, capacity: null, cost: null, alternatives: [], status: 'SEM_SALA',
        reason: compatible === 0
          ? `Nenhuma sala com ${l.enrolled}+ lugares${l.requestedFeature ? ` e "${l.requestedFeature}"` : ''}.`
          : `As ${compatible} salas compatíveis estão todas ocupadas neste horário.`,
      });
    }
  }
  // Mantém a ordem original das aulas
  return toAllocate.map((l) => result.get(l.id)!);
}

/**
 * Aplica sugestões a uma cópia das aulas. Aulas que o planeamento não conseguiu
 * alocar (SEM_SALA) ficam sem sala, para não colidirem com as salas novas.
 */
export function applySuggestions(lessons: LessonRecord[], suggestions: RoomSuggestion[], rooms: RoomRecord[]): LessonRecord[] {
  const byLesson = new Map(suggestions.map((s) => [s.lessonId, s]));
  const roomById = new Map(rooms.map((r) => [r.id, r]));
  return lessons.map((l) => {
    const s = byLesson.get(l.id);
    const room = s?.roomId ? roomById.get(s.roomId) : undefined;
    if (room) return { ...l, roomId: room.id, roomName: room.name, roomCapacity: room.capacity, roomType: room.type, roomFeatures: room.features };
    if (s) return { ...l, roomId: null, roomName: null, roomCapacity: null, roomType: null, roomFeatures: [] };
    return l;
  });
}
