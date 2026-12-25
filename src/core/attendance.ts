import { activeGroup, dancersIn } from './groups';
import { danceOf, learnMost } from './knowledge';
import { onePromiseLess, type Missed } from './mischief';
import type { GameState } from './progression';
import { createRng, mixSeed } from './rng';
import type { Student } from './types';

export type Mark = 'here' | 'away';

/** The register for the next rehearsal. It stays in the save until that rehearsal has been danced to the end. */
export interface Register {
  /** Id of the group rehearsing. */
  group: string;
  /** Who really is away. Nothing the player marks changes this. */
  away: string[];
  marks: Record<string, Mark>;
}

/** How many of a dancer's rehearsals they were there for. */
export interface Attendance {
  attended: number;
  missed: number;
}

/** Chances that one dancer, and that two, are away from a rehearsal, by group size. One dancer alone always turns up. */
export function absenceChances(size: number): { one: number; two: number } {
  return { one: size < 2 ? 0 : Math.min(0.3, 0.06 * size), two: size < 4 ? 0 : Math.min(0.15, 0.012 * size) };
}

/** A dancer's own number, so who is away does not depend on who else is in the group. */
const numberOf = (id: string) => [...id].reduce((h, c) => mixSeed(h, c.charCodeAt(0)), 7);

/**
 * Who is away from a rehearsal. It goes by how many have been finished, so putting one off, stopping it early or
 * loading the game again never changes who turns up.
 */
export function whoIsAway(seed: number, rehearsal: number, ids: readonly string[]): string[] {
  const { one, two } = absenceChances(ids.length);
  const roll = createRng(mixSeed(seed, 3, rehearsal))();
  const missing = roll < two ? 2 : roll < two + one ? 1 : 0;
  const lots = new Map(ids.map((id) => [id, createRng(mixSeed(seed, 4, rehearsal, numberOf(id)))()]));
  return [...ids].sort((a, b) => lots.get(a)! - lots.get(b)!).slice(0, missing);
}

/** Opens the register for the active group, or carries on with it. Marks already made are kept. */
export function openRegister(state: GameState): GameState {
  const { id } = activeGroup(state);
  const ids = dancersIn(state).map((s) => s.id);
  const marks = state.register?.group === id ? state.register.marks : {};
  return {
    ...state,
    register: {
      group: id,
      away: whoIsAway(state.seed, state.rehearsalsFinished, ids),
      marks: Object.fromEntries(Object.entries(marks).filter(([dancer]) => ids.includes(dancer))),
    },
  };
}

const truth = (register: Register, id: string): Mark => (register.away.includes(id) ? 'away' : 'here');

/** Marks one dancer. It records what the player saw, and changes nothing about who is there. */
export function markDancer(state: GameState, id: string, mark: Mark): GameState {
  const { register } = state;
  return register ? { ...state, register: { ...register, marks: { ...register.marks, [id]: mark } } } : state;
}

/** Marks everyone who has not been marked yet, correctly. Marks already made are left alone. */
export function fillRegister(state: GameState): GameState {
  return unmarked(state).reduce((s, id) => markDancer(s, id, truth(s.register!, id)), state);
}

export const unmarked = (state: GameState): string[] => dancersIn(state).map((s) => s.id).filter((id) => !state.register?.marks[id]);

/** Everyone whose mark does not match whether they are there. */
export function wrongMarks(state: GameState): string[] {
  const { register } = state;
  return register ? dancersIn(state).map((s) => s.id).filter((id) => register.marks[id] && register.marks[id] !== truth(register, id)) : [];
}

export function correctRegister(state: GameState): GameState {
  return wrongMarks(state).reduce((s, id) => markDancer(s, id, truth(s.register!, id)), state);
}

/** The dancers from the active group who have turned up, in the order they joined the studio. */
export const whoIsHere = (state: GameState): Student[] => dancersIn(state).filter((s) => !state.register?.away.includes(s.id));

/**
 * The rehearsal was danced to the end: everyone who was there now knows the dance, apart from anything they missed, and
 * the register goes on record.
 */
export function finishRehearsal(state: GameState, missed: Readonly<Record<string, Missed>> = {}): GameState {
  const { register } = state;
  if (!register) return state;
  const attendance = { ...state.attendance };
  for (const { id } of dancersIn(state)) {
    const { attended, missed } = attendance[id] ?? { attended: 0, missed: 0 };
    attendance[id] = register.away.includes(id) ? { attended, missed: missed + 1 } : { attended: attended + 1, missed };
  }
  const here = whoIsHere(state).map((s) => s.id);
  return {
    ...state,
    attendance,
    dances: learnMost(state.dances, danceOf(activeGroup(state)), here, missed),
    goodFor: onePromiseLess(state.goodFor, here),
    register: null,
    rehearsalsFinished: state.rehearsalsFinished + 1,
  };
}
