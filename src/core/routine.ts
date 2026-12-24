import type { MoveType } from './types';

/** Places in a routine that take any move. */
export const OPEN_PLACES = 8;
/** Further places that take only steps. They are an allowance, so steps can go anywhere in the order. */
export const STEP_PLACES = 2;
export const MAX_ROUTINE = OPEN_PLACES + STEP_PLACES;
/** What a new routine finishes on, and any routine saved before endings existed. */
export const DEFAULT_ENDING = 'jazz-hands';
/** What a new routine is danced to, and any routine saved before there was a choice. */
export const DEFAULT_TRACK = 'jazz';

/** Looks up a move's type from its id. */
export type TypeOf = (moveId: string) => MoveType;

export interface Places {
  /** Places for any move that are taken. */
  open: number;
  /** Places for steps only that are taken. */
  step: number;
}

/** How a routine fills its places. Steps use their own places first, which leaves the most room for tricks. */
export function placesUsed(routine: readonly string[], typeOf: TypeOf): Places {
  const steps = routine.filter((id) => typeOf(id) === 'step').length;
  const step = Math.min(steps, STEP_PLACES);
  return { open: routine.length - step, step };
}

/** Whether there is room for one more move of a type. */
export function hasRoom(routine: readonly string[], type: MoveType, typeOf: TypeOf): boolean {
  const used = placesUsed(routine, typeOf);
  return used.open < OPEN_PLACES || (type === 'step' && used.step < STEP_PLACES);
}

/** Adds a move at a position (the end by default). Unchanged if there is no place it can go. */
export function addMove(routine: readonly string[], moveId: string, typeOf: TypeOf, at = routine.length): string[] {
  if (!hasRoom(routine, typeOf(moveId), typeOf)) return [...routine];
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
