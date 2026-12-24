import { createRng, mixSeed, type Rng } from './rng';
import { OUTCOMES, skillFor, type MoveRules, type MoveType, type Outcome, type Student } from './types';
import { skillLevel } from './progression';
import { expectedTimingShare, rollTiming, timingShare } from './timing';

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
export const SIZE_MULTIPLIER: readonly number[] = [0, 2.8, 3.1, 3.45, 4, 4.17, 4.37, 4.56, 4.74, 4.91, 5.06];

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
  /** Beats behind the music (positive) or ahead of it (negative), one per dancer. */
  timing: number[];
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
  score: number;
  /** The average dancer's points. The rest of the score is the bonus for team size. */
  average: number;
  /** Points lost to poor timing, on top of any lost to mistakes. */
  timingCost: number;
  /** What the same routine would score with no mistakes and perfect timing. */
  perfectScore: number;
}

const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);

/** Decides the whole performance up front. The stage then plays back exactly this. */
export function judgePerformance(routine: readonly MoveRules[], students: readonly Student[], seed: number): PerformanceResult {
  const rng = createRng(seed);
  // Timing has its own dice, so it never changes who wobbles, stumbles or falls.
  const timingRng = createRng(mixSeed(seed, 0x71e));
  const danced = new Map<string, number>();
  let previous: number[] = [];
  let timingCost = 0;
  const moves = routine.map((move): MoveResult => {
    const repeats = danced.get(move.id) ?? 0;
    danced.set(move.id, repeats + 1);
    const available = Math.round(movePoints(move.difficulty) * repeatShare(repeats));
    const outcomes = students.map((s) => rollOutcome(skillLevel(s.xp[skillFor(move.type)]), move.difficulty, rng));
    const timing = students.map((s, i) => rollTiming(skillLevel(s.xp.timing), previous[i] ?? 0, timingRng));
    previous = timing;
    const points = outcomes.map((o, i) => {
      const inTime = Math.round(available * OUTCOME_SHARE[o]);
      const kept = Math.round(available * OUTCOME_SHARE[o] * timingShare(timing[i]));
      timingCost += inTime - kept;
      return kept;
    });
    return {
      moveId: move.id,
      type: move.type,
      difficulty: move.difficulty,
      available,
      outcomes,
      timing,
      points,
      total: teamScore(sum(points), students.length),
    };
  });
  const endingTiming = students.map((s, i) => rollTiming(skillLevel(s.xp.timing), previous[i] ?? 0, timingRng));
  return {
    seed,
    moves,
    endingTiming,
    score: sum(moves.map((m) => m.total)),
    average: Math.round(sum(moves.map((m) => sum(m.points))) / Math.max(1, students.length)),
    timingCost: teamScore(timingCost, students.length),
    perfectScore: sum(moves.map((m) => teamScore(m.available * students.length, students.length))),
  };
}

/** Average score to expect from a routine. */
export function likelyScore(routine: readonly MoveRules[], students: readonly Student[]): number {
  const danced = new Map<string, number>();
  let total = 0;
  for (const move of routine) {
    const repeats = danced.get(move.id) ?? 0;
    danced.set(move.id, repeats + 1);
    for (const student of students) {
      const chances = outcomeChances(skillLevel(student.xp[skillFor(move.type)]), move.difficulty);
      const share = OUTCOMES.reduce((share, o) => share + chances[o] * OUTCOME_SHARE[o], 0);
      total += movePoints(move.difficulty) * repeatShare(repeats) * share * expectedTimingShare(skillLevel(student.xp.timing));
    }
  }
  return teamScore(total, students.length);
}
