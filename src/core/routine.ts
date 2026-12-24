export const MAX_ROUTINE = 8;
/** What a new routine finishes on, and any routine saved before endings existed. */
export const DEFAULT_ENDING = 'jazz-hands';

/** Adds a move at a position (the end by default). Unchanged if the routine is full. */
export function addMove(routine: readonly string[], moveId: string, at = routine.length): string[] {
  if (routine.length >= MAX_ROUTINE) return [...routine];
  const next = [...routine];
  next.splice(Math.max(0, Math.min(at, next.length)), 0, moveId);
  return next;
}

export function removeMove(routine: readonly string[], index: number): string[] {
  return routine.filter((_, i) => i !== index);
}

/** Moves the item at `from` so that it ends up at index `to`. */
export function reorderMove(routine: readonly string[], from: number, to: number): string[] {
  if (from < 0 || from >= routine.length) return [...routine];
  const next = [...routine];
  const [item] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(to, next.length)), 0, item!);
  return next;
}
