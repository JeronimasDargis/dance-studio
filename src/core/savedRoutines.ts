import { activeGroup, changeWork, type GroupWork } from './groups';
import { cleanName } from './names';
import type { GameState, SavedRoutine } from './progression';

/** Finds a saved routine by name, ignoring capitals. */
export function findSaved(saved: readonly SavedRoutine[], name: string): SavedRoutine | undefined {
  const wanted = cleanName(name).toLowerCase();
  return saved.find((r) => r.name.toLowerCase() === wanted);
}

/** True if a saved routine is exactly the one the active group is working on, ending and music included. */
export function isCurrent(state: GameState, saved: SavedRoutine): boolean {
  return matches(activeGroup(state), saved);
}

const matches = (work: GroupWork, saved: SavedRoutine) =>
  saved.ending === work.ending && saved.track === work.track && saved.moves.length === work.routine.length && saved.moves.every((m, i) => m === work.routine[i]);

/** True if a group's routine, the active group's by default, would be lost by replacing it. */
export function hasUnsavedWork(state: GameState, work: GroupWork = activeGroup(state)): boolean {
  if (!work.routine.length) return false;
  return !state.savedRoutines.some((r) => matches(work, r));
}

/** True if the routine being worked on differs from the saved one it came from. */
export function isChanged(state: GameState): boolean {
  const { routineName } = activeGroup(state);
  const from = routineName === null ? undefined : findSaved(state.savedRoutines, routineName);
  return !from || !isCurrent(state, from);
}

/** A saved routine has a new name, or none. Every group working on it hears about it. */
function nameChanged(state: GameState, from: string, to: string | null): GameState {
  const update = <T extends GroupWork>(work: T): T => (work.routineName === from ? { ...work, routineName: to } : work);
  return { ...update(state), groups: state.groups.map(update) };
}

/** Saves the current routine under a name, replacing any saved routine that already has it. */
export function saveRoutine(state: GameState, typed: string): GameState {
  const name = cleanName(typed);
  const { routine, ending, track } = activeGroup(state);
  if (!name || !routine.length) return state;
  const entry: SavedRoutine = { name, moves: [...routine], ending, track };
  const old = findSaved(state.savedRoutines, name);
  const savedRoutines = old ? state.savedRoutines.map((r) => (r === old ? entry : r)) : [...state.savedRoutines, entry];
  return changeWork({ ...(old ? nameChanged(state, old.name, name) : state), savedRoutines }, { routineName: name });
}

export function loadRoutine(state: GameState, name: string): GameState {
  const found = findSaved(state.savedRoutines, name);
  return found ? changeWork(state, { routine: [...found.moves], ending: found.ending, track: found.track, routineName: found.name }) : state;
}

/** Renames a saved routine. Unchanged if the new name is empty or belongs to another one. */
export function renameRoutine(state: GameState, name: string, typed: string): GameState {
  const next = cleanName(typed);
  const found = findSaved(state.savedRoutines, name);
  const clash = findSaved(state.savedRoutines, next);
  if (!found || !next || (clash && clash !== found)) return state;
  return { ...nameChanged(state, found.name, next), savedRoutines: state.savedRoutines.map((r) => (r === found ? { ...r, name: next } : r)) };
}

/** Deletes a saved routine. Any group working on it keeps its moves. */
export function deleteRoutine(state: GameState, name: string): GameState {
  const found = findSaved(state.savedRoutines, name);
  if (!found) return state;
  return { ...nameChanged(state, found.name, null), savedRoutines: state.savedRoutines.filter((r) => r !== found) };
}
