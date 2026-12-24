import { getProfile, recruit, type StudentProfile } from '../data/students';
import type { GameState } from './progression';
import { SKILLS, type Student } from './types';

export const MAX_TEAM = 10;
export const MIN_TEAM = 1;

/** What the next hire costs a team of this size. It only looks at the size, so letting someone go never pays. */
export function hireCost(teamSize: number): number {
  return 40 * teamSize;
}

/** The team as people, in the same order as their skills. */
export const teamProfiles = (state: GameState): StudentProfile[] => state.students.map((s) => getProfile(s.id));

/** Who stands in each place on stage, as positions in `students`. */
export const whoStandsWhere = ({ students, lineUp }: GameState): number[] => lineUp.map((id) => students.findIndex((s) => s.id === id));

/** Two dancers change places. Unchanged if either place is empty or they are the same one. */
export function swapPlaces(state: GameState, a: number, b: number): GameState {
  const { lineUp } = state;
  if (a === b || !lineUp[a] || !lineUp[b]) return state;
  return { ...state, lineUp: lineUp.map((id, i) => (i === a ? lineUp[b] : i === b ? lineUp[a] : id)) };
}

/** Turns whatever was saved into a line-up with everyone in it once. Anyone it leaves out goes at the end, in the order they joined. */
export function mendLineUp(students: readonly Student[], saved: unknown): string[] {
  const team = students.map((s) => s.id);
  return [...new Set([...(Array.isArray(saved) ? saved.filter((id) => team.includes(id)) : []), ...team])];
}

/** Number of the next person waiting to join: the first who shares no name or colour with the team. */
function nextInLine(state: GameState): number {
  const team = teamProfiles(state);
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

/** Hires the next person in line, a beginner at everything, who takes the place that opens up on the end. Unchanged if the team is full or the money is short. */
export function hire(state: GameState): GameState {
  const cost = hireCost(state.students.length);
  if (state.students.length >= MAX_TEAM || cost > state.money) return state;
  const n = nextInLine(state);
  const { id, startingXp } = recruit(n);
  return { ...state, money: state.money - cost, students: [...state.students, { id, xp: { ...startingXp } }], lineUp: [...state.lineUp, id], recruitsMet: n + 1 };
}

/** Lets a dancer go for good, skills and all, with no refund. The others close up in the same order. Unchanged if they are the last one. */
export function dismiss(state: GameState, id: string): GameState {
  if (state.students.length <= MIN_TEAM) return state;
  const students = state.students.filter((s) => s.id !== id);
  return students.length === state.students.length ? state : { ...state, students, lineUp: state.lineUp.filter((other) => other !== id) };
}
