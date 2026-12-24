import { getProfile, recruit, type StudentProfile } from '../data/students';
import { activeGroup, changeWork, dancersIn } from './groups';
import type { GameState } from './progression';
import { SKILLS, type Student } from './types';

export const MAX_TEAM = 10;
export const MIN_TEAM = 1;

/** What the next hire costs a team of this size. It only looks at the size, so letting someone go never pays. */
export function hireCost(teamSize: number): number {
  return 40 * teamSize;
}

/** Dancers as people, in the same order as their skills. */
export const profiles = (students: readonly Student[]): StudentProfile[] => students.map((s) => getProfile(s.id));

/** Who stands in each of the active group's places on stage, as positions in `dancersIn`. */
export function whoStandsWhere(state: GameState): number[] {
  const dancers = dancersIn(state);
  return activeGroup(state).lineUp.map((id) => dancers.findIndex((s) => s.id === id));
}

/** Two dancers in the active group change places. Unchanged if either place is empty or they are the same one. */
export function swapPlaces(state: GameState, a: number, b: number): GameState {
  const { lineUp } = activeGroup(state);
  if (a === b || !lineUp[a] || !lineUp[b]) return state;
  return changeWork(state, { lineUp: lineUp.map((id, i) => (i === a ? lineUp[b] : i === b ? lineUp[a] : id)) });
}

/** Whatever was saved, with only people in the team and each of them once. */
export function mendPlaces(students: readonly Student[], saved: unknown): string[] {
  return [...new Set(Array.isArray(saved) ? saved.filter((id) => students.some((s) => s.id === id)) : [])];
}

/** The same for the main group, which has everyone in it. Anyone left out goes at the end, in the order they joined. */
export const mendLineUp = (students: readonly Student[], saved: unknown): string[] => [...new Set([...mendPlaces(students, saved), ...students.map((s) => s.id)])];

/** Number of the next person waiting to join: the first who shares no name or colour with the team. */
function nextInLine(state: GameState): number {
  const team = profiles(state.students);
  for (let n = state.recruitsMet; ; n++) {
    const { name, look } = recruit(n);
    if (!team.some((p) => p.name === name || p.look.top === look.top)) return n;
  }
}

/** Who would join next. */
export const nextRecruit = (state: GameState): StudentProfile => recruit(nextInLine(state));

/** The team if the next person joined, as the beginner they are. */
export function withNext({ students }: GameState): Student[] {
  return [...students, { id: 'next', xp: { ...recruit(0).startingXp } }];
}

/** The same, once they have caught up with the average of the others in every skill. */
export function withNextTrained({ students }: GameState): Student[] {
  const xp = { ...recruit(0).startingXp };
  for (const skill of SKILLS) xp[skill] = students.reduce((sum, s) => sum + s.xp[skill], 0) / students.length;
  return [...students, { id: 'next', xp }];
}

/** Hires the next person in line, a beginner at everything, who joins the main group only and takes the place that opens up on the end. Unchanged if the team is full or the money is short. */
export function hire(state: GameState): GameState {
  const cost = hireCost(state.students.length);
  if (state.students.length >= MAX_TEAM || cost > state.money) return state;
  const n = nextInLine(state);
  const { id, startingXp } = recruit(n);
  return { ...state, money: state.money - cost, students: [...state.students, { id, xp: { ...startingXp } }], lineUp: [...state.lineUp, id], recruitsMet: n + 1 };
}

/** Lets a dancer go for good, skills and all, with no refund. They leave every group, and the others close up in the same order. Unchanged if they are the last one. */
export function dismiss(state: GameState, id: string): GameState {
  if (state.students.length <= MIN_TEAM) return state;
  const students = state.students.filter((s) => s.id !== id);
  if (students.length === state.students.length) return state;
  const others = (lineUp: string[]) => lineUp.filter((other) => other !== id);
  // A sub-group left with nobody keeps its name and routine, and waits for someone to be put in it.
  return { ...state, students, lineUp: others(state.lineUp), groups: state.groups.map((g) => ({ ...g, lineUp: others(g.lineUp) })) };
}
