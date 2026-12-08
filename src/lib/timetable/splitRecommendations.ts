import type { LessonRecord, RoomRecord } from './types';

/**
 * Recomendações de desdobramento baseadas na capacidade e disponibilidade reais
 * das salas. A verificação é deliberadamente leve: não volta a executar o
 * algoritmo completo de alocação sobre o horário inteiro para cada turno.
 */
export interface SplitRecommendation {
  shiftId: string;
  courseAcronym: string;
  shiftName: string;
  enrolled: number;
  requestedFeature: string | null;
  lessonCount: number;
  sessionsWithoutSingleRoom: number;
  smallestAvailableCapacity: number;
  largestAvailableCapacity: number;
  parts: number;
  partSizes: number[];
  exampleRooms: { shiftName: string; enrolled: number; roomName: string; roomCapacity: number | null }[];
  exampleDate: string;
  exampleTime: string;
}

export type SplitRecommendationLesson = Pick<LessonRecord,
  'id' | 'shiftId' | 'shiftName' | 'courseAcronym' | 'parentShiftId' | 'enrolled' |
  'requestedFeature' | 'needsRoom' | 'roomId' | 'start' | 'end' | 'dayKey'
>;

interface OccupiedInterval {
  shiftId: string;
  start: number;
  end: number;
}

interface SessionAvailability {
  lesson: SplitRecommendationLesson;
  rooms: RoomRecord[];
}

const overlaps = (aStart: number, aEnd: number, bStart: number, bEnd: number) =>
  aStart < bEnd && bStart < aEnd;

function matchesRequirement(room: RoomRecord, requested: string | null): boolean {
  if (!requested) return true;
  const expected = requested.trim().toLocaleLowerCase('pt-PT');
  return room.type.trim().toLocaleLowerCase('pt-PT') === expected
    || room.features.some((feature) => feature.trim().toLocaleLowerCase('pt-PT') === expected);
}

function distributeStudents(enrolled: number, parts: number): number[] {
  const base = Math.floor(enrolled / parts);
  const extra = enrolled % parts;
  return Array.from({ length: parts }, (_, index) => base + (index < extra ? 1 : 0));
}

/** Atribui a cada grupo a sala mais pequena que ainda tem capacidade suficiente. */
function assignRooms(availableRooms: RoomRecord[], partSizes: number[]): RoomRecord[] | null {
  const remaining = [...availableRooms].sort((a, b) => a.capacity - b.capacity || a.name.localeCompare(b.name));
  const largestGroups = [...partSizes].sort((a, b) => b - a);
  const assigned: RoomRecord[] = [];

  for (const groupSize of largestGroups) {
    const index = remaining.findIndex((room) => room.capacity >= groupSize);
    if (index < 0) return null;
    assigned.push(remaining[index]);
    remaining.splice(index, 1);
  }

  return assigned;
}

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString('pt-PT');
}

function formatTime(start: number, end: number): string {
  const format = (value: number) => new Date(value).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
  return `${format(start)}–${format(end)}`;
}

export function findSplitRecommendations(
  lessons: SplitRecommendationLesson[],
  rooms: RoomRecord[],
  maxParts = 6,
): SplitRecommendation[] {
  if (lessons.length === 0 || rooms.length === 0) return [];

  // Índice de ocupação construído uma única vez para todo o horário.
  const occupied = new Map<string, Map<number, OccupiedInterval[]>>();
  for (const lesson of lessons) {
    if (!lesson.roomId) continue;
    let byDay = occupied.get(lesson.roomId);
    if (!byDay) occupied.set(lesson.roomId, (byDay = new Map()));
    const intervals = byDay.get(lesson.dayKey);
    const entry = { shiftId: lesson.shiftId, start: lesson.start, end: lesson.end };
    if (intervals) intervals.push(entry);
    else byDay.set(lesson.dayKey, [entry]);
  }

  const grouped = new Map<string, SplitRecommendationLesson[]>();
  for (const lesson of lessons) {
    if (lesson.parentShiftId) continue;
    const group = grouped.get(lesson.shiftId);
    if (group) group.push(lesson);
    else grouped.set(lesson.shiftId, [lesson]);
  }

  const recommendations: SplitRecommendation[] = [];
  for (const [shiftId, shiftLessons] of grouped) {
    const first = shiftLessons[0];
    if (!first.needsRoom || first.enrolled <= 1 || shiftLessons.some((lesson) => !lesson.needsRoom)) continue;

    // Um desdobramento só é válido quando as sessões originais do turno não
    // colidem entre si. As partes novas decorrem em paralelo em cada sessão.
    const orderedLessons = [...shiftLessons].sort((a, b) => a.dayKey - b.dayKey || a.start - b.start || a.end - b.end);
    let hasInternalOverlap = false;
    let previous: SplitRecommendationLesson | undefined;
    for (const lesson of orderedLessons) {
      if (previous && previous.dayKey === lesson.dayKey && overlaps(previous.start, previous.end, lesson.start, lesson.end)) {
        hasInternalOverlap = true;
        break;
      }
      previous = lesson;
    }
    if (hasInternalOverlap) continue;

    const availability: SessionAvailability[] = shiftLessons.map((lesson) => {
      const availableRooms = rooms.filter((room) => {
        if (room.capacity <= 0 || !matchesRequirement(room, lesson.requestedFeature)) return false;
        const intervals = occupied.get(room.id)?.get(lesson.dayKey) ?? [];
        return !intervals.some((interval) =>
          interval.shiftId !== shiftId && overlaps(lesson.start, lesson.end, interval.start, interval.end),
        );
      });
      return { lesson, rooms: availableRooms };
    });

    const sessionsWithoutSingleRoom = availability.filter(({ lesson, rooms: available }) =>
      !available.some((room) => room.capacity >= lesson.enrolled),
    );
    if (sessionsWithoutSingleRoom.length === 0) continue;

    const largestRoomsForThoseSessions = sessionsWithoutSingleRoom.map(({ rooms: available }) =>
      Math.max(0, ...available.map((room) => room.capacity)),
    );
    const smallestAvailableCapacity = Math.min(...largestRoomsForThoseSessions);
    const largestAvailableCapacity = Math.max(...largestRoomsForThoseSessions);

    let selectedParts: number | null = null;
    let selectedSizes: number[] = [];
    for (let parts = 2; parts <= maxParts; parts++) {
      const sizes = distributeStudents(first.enrolled, parts);
      // Cada sessão precisa de uma sala distinta e compatível para cada parte.
      // Como as sessões do turno não se sobrepõem, esta validação é suficiente
      // para garantir a disponibilidade ao longo de todo o turno.
      if (!availability.every(({ rooms: available }) => assignRooms(available, sizes) !== null)) continue;
      selectedParts = parts;
      selectedSizes = sizes;
      break;
    }
    if (!selectedParts) continue;

    const firstSlot = [...shiftLessons].sort((a, b) => a.start - b.start)[0];
    const firstSlotAvailability = availability.find(({ lesson }) => lesson.id === firstSlot.id)?.rooms ?? [];
    const exampleAssignment = assignRooms(firstSlotAvailability, selectedSizes) ?? [];
    const exampleRooms = exampleAssignment.map((room, index) => ({
      shiftName: `${first.shiftName}-${String.fromCharCode(65 + index)}`,
      enrolled: [...selectedSizes].sort((a, b) => b - a)[index],
      roomName: room.name,
      roomCapacity: room.capacity,
    }));

    recommendations.push({
      shiftId,
      courseAcronym: first.courseAcronym,
      shiftName: first.shiftName,
      enrolled: first.enrolled,
      requestedFeature: first.requestedFeature,
      lessonCount: shiftLessons.length,
      sessionsWithoutSingleRoom: sessionsWithoutSingleRoom.length,
      smallestAvailableCapacity,
      largestAvailableCapacity,
      parts: selectedParts,
      partSizes: selectedSizes,
      exampleRooms,
      exampleDate: formatDate(firstSlot.start),
      exampleTime: formatTime(firstSlot.start, firstSlot.end),
    });
  }

  return recommendations.sort((a, b) =>
    b.sessionsWithoutSingleRoom - a.sessionsWithoutSingleRoom || b.enrolled - a.enrolled,
  );
}
