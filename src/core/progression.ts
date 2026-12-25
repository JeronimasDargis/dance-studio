import type { Attendance, Register } from './attendance';
import { dancersIn, type Group, type GroupWork } from './groups';
import type { KnownDance } from './knowledge';
import { refillNotes, type OpenNotes, type PastNote } from './notes';
import type { PerformanceResult } from './scoring';
import { SKILLS, TRICK_TYPES, type Competition, type Medal, type MoveType, type Skill, type SkillXp, type Student } from './types';

export const MAX_LEVEL = 20;

/** Experience needed to go from `level` to the next one. */
export function xpToNext(level: number): number {
  return 20 + 8 * level;
}

/** Total experience needed to reach a level, starting from level 1. */
export function xpForLevel(level: number): number {
  let total = 0;
  for (let l = 1; l < level; l++) total += xpToNext(l);
  return total;
}

export const MAX_XP = xpForLevel(MAX_LEVEL);

/** Level including progress towards the next, for example 3.5. Mistake chances use this. */
export function skillLevel(xp: number): number {
  let level = 1;
  let left = Math.max(0, xp);
  while (level < MAX_LEVEL && left >= xpToNext(level)) {
    left -= xpToNext(level);
    level++;
  }
  return level >= MAX_LEVEL ? MAX_LEVEL : level + left / xpToNext(level);
}

export function addXp(xp: number, gain: number): number {
  return Math.min(MAX_XP, xp + Math.max(0, gain));
}

/** Experience for dancing one move in a competition. Harder moves teach more, falls teach half. */
export function moveXp(difficulty: number, fell: boolean, factor: number): number {
  return Math.round((2 + difficulty) * factor * (fell ? 0.5 : 1));
}

export function xpEarned(result: PerformanceResult, dancerIndex: number, factor: number): SkillXp {
  const earned: SkillXp = { turn: 0, leap: 0, jump: 0, timing: 0 };
  let tricks = 0;
  for (const move of result.moves) {
    const xp = moveXp(move.difficulty, move.outcomes[dancerIndex] === 'fall', factor);
    if (move.type === 'step') {
      earned.timing += xp;
    } else {
      earned[move.type] += xp;
      tricks += xp;
    }
  }
  // Every trick trains timing too, so it gets their average to grow at their pace. Steps train only timing.
  earned.timing += Math.round(tricks / TRICK_TYPES.length);
  return earned;
}

export function medalFor(score: number, competition: Competition): Medal | null {
  for (const medal of ['gold', 'silver', 'bronze'] as const) {
    if (score >= competition.targets[medal]) return medal;
  }
  return null;
}

/** A training class gives one student a fixed amount of experience in one skill. */
export const TRAINING_XP = 60;

export function trainingCost(xp: number): number {
  return 30 + 10 * Math.floor(skillLevel(xp));
}

export interface SavedRoutine {
  /** Unique, ignoring capitals. */
  name: string;
  moves: string[];
  /** The pose it finishes on. */
  ending: string;
  /** The music it is danced to. */
  track: string;
}

/** The studio. Its own line-up, routine and music are the main group's. */
export interface GameState extends GroupWork {
  money: number;
  /** Everyone in the studio, in the order they joined. The dice follow this order, so where people stand never matters to them. */
  students: Student[];
  /** The sub-groups. Any group can be left with nobody in it when its last dancer leaves the studio. */
  groups: Group[];
  /** Id of the group being worked on, which is the one that performs. */
  active: string;
  /** How many people have come looking for a place so far, so nobody who left comes back. */
  recruitsMet: number;
  savedRoutines: SavedRoutine[];
  /** Best medal so far at each competition. */
  medals: Record<string, Medal>;
  /** Base for all random rolls, fixed when the studio opens. */
  seed: number;
  competitionsDanced: number;
  /** Rehearsals started, which sets their dice. */
  rehearsalsDanced: number;
  /** Rehearsals danced to the end, which sets who is away from the next one. */
  rehearsalsFinished: number;
  /** Every dance that has been rehearsed, and who knows it. */
  dances: KnownDance[];
  /** By dancer. Anyone not here has had no rehearsals yet. */
  attendance: Record<string, Attendance>;
  /** The register for a rehearsal that has not been danced to the end yet. */
  register: Register | null;
  /** Notes being written about the last rehearsal, until the player finishes them. */
  openNotes: OpenNotes | null;
  /** Ids of those who have had their note, and cannot have another until they next compete. */
  noted: string[];
  /** By dancer, oldest first. */
  pastNotes: Record<string, PastNote[]>;
  /** By dancer, how many more rehearsals they will behave in, now that their parent has heard. */
  goodFor: Record<string, number>;
}

/** Buys one class. Returns the same state if it cannot be bought. */
export function train(state: GameState, studentId: string, skill: Skill): GameState {
  const student = state.students.find((s) => s.id === studentId);
  if (!student || student.xp[skill] >= MAX_XP) return state;
  const cost = trainingCost(student.xp[skill]);
  if (cost > state.money) return state;
  return {
    ...state,
    money: state.money - cost,
    students: state.students.map((s) =>
      s === student ? { ...s, xp: { ...s.xp, [skill]: addXp(s.xp[skill], TRAINING_XP) } } : s,
    ),
  };
}

const MEDAL_RANK: Record<Medal, number> = { bronze: 1, silver: 2, gold: 3 };

/** The first competition is always open. Each later one opens with any medal at the one before. */
export function isUnlocked(state: GameState, competitions: readonly Competition[], index: number): boolean {
  return index === 0 || state.medals[competitions[index - 1]!.id] !== undefined;
}

export const MIN_COMPETITION_MOVES = 4;

/** Why a routine cannot be entered, or null if it can. Steps are welcome but never required. */
export function entryProblem(types: readonly MoveType[]): string | null {
  if (types.length < MIN_COMPETITION_MOVES) return `Judges want at least ${MIN_COMPETITION_MOVES} moves.`;
  const missing = TRICK_TYPES.filter((t) => !types.includes(t));
  if (missing.length) return `Judges want at least one ${missing.join(' and one ')}.`;
  return null;
}

export interface CompetitionReward {
  medal: Medal | null;
  prize: number;
  entryFee: number;
  /** One for each dancer who performed, in the order they joined. */
  xp: SkillXp[];
  unlockedNext: boolean;
}

/**
 * Works out the fee, prize, experience and medal together, so they are saved in one go. The result is the active
 * group's, so only they learn from it. The rest belongs to the studio.
 */
export function settleCompetition(
  state: GameState,
  competition: Competition,
  result: PerformanceResult,
): { state: GameState; reward: CompetitionReward } {
  const medal = medalFor(result.score, competition);
  const prize = medal ? competition.prizes[medal] : 0;
  const danced = dancersIn(state);
  const xp = danced.map((_, i) => xpEarned(result, i, competition.xpFactor));
  const previous = state.medals[competition.id];
  const better = medal && (!previous || MEDAL_RANK[medal] > MEDAL_RANK[previous]);
  return {
    state: {
      ...state,
      money: state.money - competition.entryFee + prize,
      competitionsDanced: state.competitionsDanced + 1,
      noted: refillNotes(state),
      medals: better ? { ...state.medals, [competition.id]: medal } : state.medals,
      students: state.students.map((s) => {
        const earned = xp[danced.indexOf(s)];
        return earned ? { ...s, xp: Object.fromEntries(SKILLS.map((skill) => [skill, addXp(s.xp[skill], earned[skill])])) as SkillXp } : s;
      }),
    },
    reward: { medal, prize, entryFee: competition.entryFee, xp, unlockedNext: medal !== null && !previous },
  };
}
