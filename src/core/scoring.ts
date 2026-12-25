import type { Knowledge } from './knowledge';
import type { Missed } from './mischief';
import { createRng, mixSeed, type Rng } from './rng';
import { OUTCOMES, skillFor, type MoveRules, type MoveType, type Outcome, type Student } from './types';
import { skillLevel } from './progression';
import { expectedTimingShare, rollTiming, timingShare, WORST_TIMING } from './timing';

/** Share of a move's points each outcome keeps. */
export const OUTCOME_SHARE: Record<Outcome, number> = { clean: 1, wobble: 0.7, stumble: 0.35, fall: 0 };

/** Points one dancer earns for a clean go at a move. */
export function movePoints(difficulty: number): number {
  return 10 + 5 * difficulty;
}

/**
 * A team scores its average dancer's points times this, by team size. Four is exactly 4, so a team
 * of four scores the sum of its dancers. Above four it grows more slowly than the team does, so an
 * extra dancer only helps once they are nearly as good as the rest. Below four it falls away fast,
 * so dropping the weakest dancer costs points, but one beginner can still win the first medal.
 */
export const SIZE_MULTIPLIER: readonly number[] = [0, 2.8, 3.1, 3.45, 4, 4.17, 4.37, 4.56, 4.74, 4.91, 5.06, 5.2, 5.33, 5.45, 5.56, 5.66];

export function sizeMultiplier(teamSize: number): number {
  return SIZE_MULTIPLIER[Math.min(teamSize, SIZE_MULTIPLIER.length - 1)];
}

/** Turns the points of every dancer added together into the team's score. */
export function teamScore(sum: number, teamSize: number): number {
  return teamSize ? Math.round((sum * sizeMultiplier(teamSize)) / teamSize) : 0;
}

/** Judges tire of repeats: full marks first time, then 60%, then 30%. */
export function repeatShare(timesAlreadyDanced: number): number {
  return [1, 0.6][timesAlreadyDanced] ?? 0.3;
}

/** The skill level at which a move is comfortable. */
export function comfortableLevel(difficulty: number): number {
  return difficulty * 2;
}

/** Chance of each outcome for a dancer of this level attempting a move of this difficulty. */
export function outcomeChances(level: number, difficulty: number): Record<Outcome, number> {
  const margin = level - comfortableLevel(difficulty);
  const clean = Math.min(0.98, 1 / (1 + Math.exp(-(margin + 2.5) / 2)));
  const miss = 1 - clean;
  // The further out of their depth, the worse the mistake.
  const depth = Math.min(1, Math.max(0, -margin / 12));
  const fall = miss * (0.08 + 0.55 * depth);
  const stumble = miss * 0.32;
  return { clean, wobble: miss - fall - stumble, stumble, fall };
}

/** Someone who does not know a move dances it as if they were this many levels worse. */
export const CONFUSED_LEVELS = 4;
/** They also wait to see what the others do, so they are this many beats late: well beyond the worst timing of anyone who knows it. */
export const CONFUSED_LATE: readonly [number, number] = [0.8, 0.95];

export function rollOutcome(level: number, difficulty: number, rng: Rng): Outcome {
  const chances = outcomeChances(level, difficulty);
  let roll = rng();
  for (const outcome of ['fall', 'stumble', 'wobble'] as const) {
    if (roll < chances[outcome]) return outcome;
    roll -= chances[outcome];
  }
  return 'clean';
}

export interface MoveResult {
  moveId: string;
  type: MoveType;
  difficulty: number;
  /** Points per dancer if clean, after any deduction for repeats. */
  available: number;
  /** One per dancer, in student order. */
  outcomes: Outcome[];
  /** What each would have done had they known the move, with the same dice. Only differs for someone who is confused. */
  own: Outcome[];
  /** Beats behind the music (positive) or ahead of it (negative), one per dancer. */
  timing: number[];
  /** Who did not know the move, one per dancer. */
  confused: boolean[];
  /** Who was not dancing, one per dancer. They score nothing, and nothing else about the move says anything about them. */
  missed: boolean[];
  points: number[];
  /** The team's score for the move: the average dancer's points times the size multiplier. */
  total: number;
}

export interface PerformanceResult {
  /** The dice it was rolled with. The stage uses it to vary how mistakes look. */
  seed: number;
  moves: MoveResult[];
  /** How early or late each dancer hits the ending. It carries no points. */
  endingTiming: number[];
  endingConfused: boolean[];
  endingMissed: boolean[];
  score: number;
  /** The average dancer's points. The rest of the score is the bonus for team size. */
  average: number;
  /** Points lost to poor timing by dancers who knew the move, on top of any lost to mistakes. */
  timingCost: number;
  /** What not knowing the dance cost: the difference if the same dancers had known it, with the same dice. */
  confusionCost: number;
  /** What the same routine would score with no mistakes and perfect timing. */
  perfectScore: number;
}

const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);

/**
 * Decides the whole performance up front. The stage then plays back exactly this. `knowledge` says what each dancer
 * knows of the dance. Without it they all know everything. `missed` says who danced only some of it, by id. It uses up the
 * same dice, so everyone else does exactly as they would have.
 */
export function judgePerformance(routine: readonly MoveRules[], students: readonly Student[], seed: number, knowledge?: readonly Knowledge[], missed: Readonly<Record<string, Missed>> = {}): PerformanceResult {
  const rng = createRng(seed);
  // Timing has its own dice, so it never changes who wobbles, stumbles or falls.
  const timingRng = createRng(mixSeed(seed, 0x71e));
  // So does confusion. Everyone still uses up their usual rolls, so nobody's confusion changes how anyone else does.
  const confusedRng = createRng(mixSeed(seed, 0xc0f));
  const danced = new Map<string, number>();
  let previous: number[] = [];
  let timingCost = 0;
  let confusionCost = 0;
  /** How late each dancer is, both as it happens and if they had known the dance. */
  const rollLate = (lost: readonly boolean[]) => {
    const known = students.map((s, i) => rollTiming(skillLevel(s.xp.timing), previous[i] ?? 0, timingRng));
    const late = known.map((t, i) => {
      const [least, most] = CONFUSED_LATE;
      const wait = least + (most - least) * confusedRng();
      return lost[i] ? wait : t;
    });
    previous = late.map((t) => Math.min(t, WORST_TIMING));
    return { known, late };
  };
  const moves = routine.map((move, at): MoveResult => {
    const repeats = danced.get(move.id) ?? 0;
    danced.set(move.id, repeats + 1);
    const available = Math.round(movePoints(move.difficulty) * repeatShare(repeats));
    const confused = students.map((_, i) => knowledge?.[i]?.moves[at] === false);
    const rolls = students.map(() => rng());
    const outcome = (i: number, lost: boolean) => {
      const level = skillLevel(students[i].xp[skillFor(move.type)]);
      return rollOutcome(lost ? level - CONFUSED_LEVELS : level, move.difficulty, () => rolls[i]);
    };
    const outcomes = students.map((_, i) => outcome(i, confused[i]));
    const own = students.map((_, i) => outcome(i, false));
    const { known, late: timing } = rollLate(confused);
    const sat = students.map((s) => !!missed[s.id]?.moves.includes(at));
    const points = outcomes.map((o, i) => {
      if (sat[i]) return 0;
      const inTime = Math.round(available * OUTCOME_SHARE[o]);
      const kept = Math.round(available * OUTCOME_SHARE[o] * timingShare(timing[i]));
      if (confused[i]) confusionCost += Math.round(available * OUTCOME_SHARE[own[i]] * timingShare(known[i])) - kept;
      else timingCost += inTime - kept;
      return kept;
    });
    return {
      moveId: move.id,
      type: move.type,
      difficulty: move.difficulty,
      available,
      outcomes: outcomes.map((o, i) => (sat[i] ? 'clean' : o)),
      own: own.map((o, i) => (sat[i] ? 'clean' : o)),
      timing: timing.map((t, i) => (sat[i] ? 0 : t)),
      confused: confused.map((c, i) => c && !sat[i]),
      missed: sat,
      points,
      total: teamScore(sum(points), students.length),
    };
  });
  const endingConfused = students.map((_, i) => knowledge?.[i]?.ending === false);
  const endingMissed = students.map((s) => !!missed[s.id]?.ending);
  const endingTiming = rollLate(endingConfused).late.map((t, i) => (endingMissed[i] ? 0 : t));
  return {
    seed,
    moves,
    endingTiming,
    endingConfused: endingConfused.map((c, i) => c && !endingMissed[i]),
    endingMissed,
    score: sum(moves.map((m) => m.total)),
    average: Math.round(sum(moves.map((m) => sum(m.points))) / Math.max(1, students.length)),
    timingCost: teamScore(timingCost, students.length),
    confusionCost: Math.max(0, teamScore(confusionCost, students.length)),
    perfectScore: sum(moves.map((m) => teamScore(m.available * students.length, students.length))),
  };
}

/** Average score to expect from a routine. Pass what each dancer knows of it to allow for confusion. */
export function likelyScore(routine: readonly MoveRules[], students: readonly Student[], knowledge?: readonly Knowledge[]): number {
  const danced = new Map<string, number>();
  let total = 0;
  routine.forEach((move, at) => {
    const repeats = danced.get(move.id) ?? 0;
    danced.set(move.id, repeats + 1);
    students.forEach((student, i) => {
      const lost = knowledge?.[i]?.moves[at] === false;
      const level = skillLevel(student.xp[skillFor(move.type)]);
      const chances = outcomeChances(lost ? level - CONFUSED_LEVELS : level, move.difficulty);
      const share = OUTCOMES.reduce((share, o) => share + chances[o] * OUTCOME_SHARE[o], 0);
      total += movePoints(move.difficulty) * repeatShare(repeats) * share * (lost ? timingShare(CONFUSED_LATE[0]) : expectedTimingShare(skillLevel(student.xp.timing)));
    });
  });
  return teamScore(total, students.length);
}
