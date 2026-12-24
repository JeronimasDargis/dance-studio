import { cleanName } from './names';
import type { GameState } from './progression';
import type { Student } from './types';

/** How many sub-groups a studio can have beside its main group. */
export const MAX_GROUPS = 3;
export const MAX_GROUP_NAME = 20;
/** The most dancers a studio can employ. Change it here and everything follows. A save with more keeps them all, but cannot hire. */
export const MAX_STUDIO = 15;
/** The most dancers a group can have, and so the most there can ever be on stage. Any group has room for the whole studio. */
export const MAX_IN_GROUP = MAX_STUDIO;
/** The id of the main group, which is always there. */
export const MAIN = 'main';
export const MAIN_NAME = 'Main group';

/** What each group has of its own. The main group's is kept in the game state itself. */
export interface GroupWork {
  /** Who is in the group and where each stands on stage, by id, from the audience's left. */
  lineUp: string[];
  /** The routine being worked on: move ids, in order. */
  routine: string[];
  /** The pose the routine finishes on: an ending id. */
  ending: string;
  /** The music the routine is danced to: a track id. Style only, with no effect on the score. */
  track: string;
  /** Name of the saved routine being worked on, or null if it has never been saved. */
  routineName: string | null;
}

export interface Group extends GroupWork {
  id: string;
  name: string;
}

/** The main group first, then the sub-groups. */
export function allGroups(state: GameState): Group[] {
  const { lineUp, routine, ending, track, routineName } = state;
  return [{ id: MAIN, name: MAIN_NAME, lineUp, routine, ending, track, routineName }, ...state.groups];
}

/** The group being worked on, which is also the one that performs. */
export function activeGroup(state: GameState): Group {
  const all = allGroups(state);
  return all.find((g) => g.id === state.active) ?? all[0]!;
}

/** The dancers in a group, in the order they joined the studio. Pass the state itself for the main group. Dice, scores and experience all follow this order. */
export function dancersIn(state: GameState, group: Pick<GroupWork, 'lineUp'> = activeGroup(state)): Student[] {
  return state.students.filter((s) => group.lineUp.includes(s.id));
}

/** Changes the routine, music or line-up of the group being worked on, and of no other. */
export function changeWork(state: GameState, change: Partial<GroupWork>): GameState {
  return changeGroup(state, activeGroup(state).id, change);
}

function changeGroup(state: GameState, id: string, change: Partial<Group>): GameState {
  if (id !== MAIN) return { ...state, groups: state.groups.map((g) => (g.id === id ? { ...g, ...change } : g)) };
  const { id: _, name, ...work } = change;
  return { ...state, ...work };
}

/** The groups a dancer is in, the main one first. */
export const groupsOf = (state: GameState, dancer: string): Group[] => allGroups(state).filter((g) => g.lineUp.includes(dancer));

/** Chooses the group to work on. Unchanged if there is no such group. */
export function chooseGroup(state: GameState, id: string): GameState {
  return id !== state.active && allGroups(state).some((g) => g.id === id) ? { ...state, active: id } : state;
}

/** Why a sub-group cannot have this name, or null if it can. Pass its id when renaming, so it can keep its own. */
export function nameProblem(state: GameState, typed: string, id?: string): string | null {
  const name = cleanName(typed, MAX_GROUP_NAME).toLowerCase();
  if (!name) return 'Type a name first.';
  const clash = allGroups(state).find((g) => g.id !== id && g.name.toLowerCase() === name);
  return clash ? `You already have a group called ${clash.name}.` : null;
}

/** A name nobody has used, to start from. */
export function suggestName(state: GameState): string {
  for (let n = 1; ; n++) if (!nameProblem(state, `Group ${n}`)) return `Group ${n}`;
}

/** Those who are staying keep their order, and anyone new goes on the end in the order they joined the studio. */
function placesFor(state: GameState, members: readonly string[], before: readonly string[] = []): string[] {
  const team = state.students.map((s) => s.id).filter((id) => members.includes(id));
  return [...before.filter((id) => team.includes(id)), ...team.filter((id) => !before.includes(id))];
}

const fits = (lineUp: readonly string[]) => lineUp.length > 0 && lineUp.length <= MAX_IN_GROUP;

/** Makes a sub-group and turns to it. It starts with the main group's routine. Unchanged with a bad name, nobody in it, too many in it, or no room for another group. */
export function createGroup(state: GameState, typed: string, members: readonly string[]): GameState {
  const lineUp = placesFor(state, members);
  if (state.groups.length >= MAX_GROUPS || nameProblem(state, typed) || !fits(lineUp)) return state;
  let n = 1;
  while (state.groups.some((g) => g.id === `group-${n}`)) n++;
  const { routine, ending, track, routineName } = state;
  const group: Group = { id: `group-${n}`, name: cleanName(typed, MAX_GROUP_NAME), lineUp, routine: [...routine], ending, track, routineName };
  return { ...state, groups: [...state.groups, group], active: group.id };
}

/** Changes who is in a group, and a sub-group's name. Nobody leaves the studio. The main group keeps its name. Unchanged with a bad name, nobody in it or too many. */
export function editGroup(state: GameState, id: string, typed: string, members: readonly string[]): GameState {
  const group = allGroups(state).find((g) => g.id === id);
  if (!group || (id !== MAIN && nameProblem(state, typed, id))) return state;
  const lineUp = placesFor(state, members, group.lineUp);
  return fits(lineUp) ? changeGroup(state, id, { name: cleanName(typed, MAX_GROUP_NAME), lineUp }) : state;
}

/** Everyone in the studio who is not in the main group, as far as there is room for them. */
export const notInMain = (state: GameState): string[] => state.students.map((s) => s.id).filter((id) => !state.lineUp.includes(id)).slice(0, Math.max(0, MAX_IN_GROUP - state.lineUp.length));

/** Puts the rest of the studio in the main group, behind those already in it. */
export const everyoneInMain = (state: GameState): GameState => ({ ...state, lineUp: [...state.lineUp, ...notInMain(state)] });

/** Deletes a sub-group. Its dancers stay in the studio, and the main group takes its place on the floor. */
export function deleteGroup(state: GameState, id: string): GameState {
  if (!state.groups.some((g) => g.id === id)) return state;
  return { ...state, groups: state.groups.filter((g) => g.id !== id), active: state.active === id ? MAIN : state.active };
}
