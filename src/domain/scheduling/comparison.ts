export type ScheduleIdentity = { id: string };

export type SchedulePair<T extends ScheduleIdentity> = {
  left: T | null;
  right: T | null;
  error?: string;
};

/**
 * Resolve two distinct saved schedules. Missing IDs select the first available
 * alternative, while stale explicit IDs are reported instead of silently
 * comparing a different timetable.
 */
export function selectSchedulePair<T extends ScheduleIdentity>(
  schedules: T[],
  leftId?: string,
  rightId?: string
): SchedulePair<T> {
  const requestedLeft = leftId ? schedules.find(schedule => schedule.id === leftId) : undefined;
  const requestedRight = rightId ? schedules.find(schedule => schedule.id === rightId) : undefined;

  if (leftId && !requestedLeft) {
    return { left: null, right: null, error: 'O horário A já não existe. Escolhe outra versão.' };
  }
  if (rightId && !requestedRight) {
    return { left: null, right: null, error: 'O horário B já não existe. Escolhe outra versão.' };
  }

  const left = requestedLeft
    ?? schedules.find(schedule => schedule.id !== requestedRight?.id)
    ?? null;
  const right = requestedRight
    ?? schedules.find(schedule => schedule.id !== left?.id)
    ?? null;

  if (left && right && left.id === right.id) {
    return { left: null, right: null, error: 'Seleciona duas versões diferentes para comparar.' };
  }

  return { left, right };
}
