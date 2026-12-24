import type { GameState, SavedRoutine } from './progression';

export const MAX_NAME = 30;

/** Tidies a typed name: no stray spaces, not too long. May come back empty. */
export function cleanName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME).trim();
}

/** Finds a saved routine by name, ignoring capitals. */
export function findSaved(saved: readonly SavedRoutine[], name: string): SavedRoutine | undefined {
  const wanted = cleanName(name).toLowerCase();
  return saved.find((r) => r.name.toLowerCase() === wanted);
}

/** True if a saved routine is exactly the one being worked on, ending and music included. */
export function isCurrent(state: GameState, saved: SavedRoutine): boolean {
  return saved.ending === state.ending && saved.track === state.track && saved.moves.length === state.routine.length && saved.moves.every((m, i) => m === state.routine[i]);
}

/** True if the current routine would be lost by replacing it. */
export function hasUnsavedWork(state: GameState): boolean {
  if (!state.routine.length) return false;
  return !state.savedRoutines.some((r) => isCurrent(state, r));
}

/** True if the routine being worked on differs from the saved one it came from. */
export function isChanged(state: GameState): boolean {
  const from = state.routineName === null ? undefined : findSaved(state.savedRoutines, state.routineName);
  return !from || !isCurrent(state, from);
}

/** Saves the current routine under a name, replacing any saved routine that already has it. */
export function saveRoutine(state: GameState, typed: string): GameState {
  const name = cleanName(typed);
  if (!name || !state.routine.length) return state;
  const entry: SavedRoutine = { name, moves: [...state.routine], ending: state.ending, track: state.track };
  const old = findSaved(state.savedRoutines, name);
  const savedRoutines = old ? state.savedRoutines.map((r) => (r === old ? entry : r)) : [...state.savedRoutines, entry];
  return { ...state, savedRoutines, routineName: name };
}

export function loadRoutine(state: GameState, name: string): GameState {
  const found = findSaved(state.savedRoutines, name);
  return found ? { ...state, routine: [...found.moves], ending: found.ending, track: found.track, routineName: found.name } : state;
}

/** Renames a saved routine. Unchanged if the new name is empty or belongs to another one. */
export function renameRoutine(state: GameState, name: string, typed: string): GameState {
  const next = cleanName(typed);
  const found = findSaved(state.savedRoutines, name);
  const clash = findSaved(state.savedRoutines, next);
  if (!found || !next || (clash && clash !== found)) return state;
  return {
    ...state,
    savedRoutines: state.savedRoutines.map((r) => (r === found ? { ...r, name: next } : r)),
    routineName: state.routineName === found.name ? next : state.routineName,
  };
}

/** Deletes a saved routine. The routine being worked on stays as it is. */
export function deleteRoutine(state: GameState, name: string): GameState {
  const found = findSaved(state.savedRoutines, name);
  if (!found) return state;
  return {
    ...state,
    savedRoutines: state.savedRoutines.filter((r) => r !== found),
    routineName: state.routineName === found.name ? null : state.routineName,
  };
}
