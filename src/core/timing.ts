import { MAX_LEVEL } from './progression';
import type { Rng } from './rng';

/** Within a tenth of a beat (about 50 ms) counts as on the beat. */
export const ON_BEAT = 0.1;
/** Never further off than this, so everyone is still dancing the same routine. */
export const WORST_TIMING = 0.5;
/** Biggest change between one move and the next, so nobody has to lurch to catch up. */
export const MAX_TIMING_CHANGE = 0.65;

/** The furthest off the beat a dancer of this level gets, in beats. */
export function timingSpread(level: number): number {
  const toLearn = (MAX_LEVEL - level) / (MAX_LEVEL - 1);
  return 0.02 + (WORST_TIMING - 0.02) * toLearn ** 1.2;
}

/** How a random number from 0 to 1 becomes a share of the spread. Beginners are rarely spot on by luck. */
const lean = (roll: number) => roll ** 0.7;

/**
 * Rolls how far off the beat a dancer is for one move: positive is late, negative early.
 * It is measured from the music, not from the move before, so it cannot build up.
 */
export function rollTiming(level: number, previous: number, rng: Rng): number {
  const size = timingSpread(level) * lean(rng());
  const offset = rng() < 0.5 ? -size : size;
  return Math.abs(offset - previous) > MAX_TIMING_CHANGE ? -offset : offset;
}

/** Share of a move's points kept: all of them on the beat, falling to 60% at half a beat off. */
export function timingShare(offset: number): number {
  const off = (Math.abs(offset) - ON_BEAT) / (WORST_TIMING - ON_BEAT);
  return 1 - 0.4 * Math.min(1, Math.max(0, off));
}

/** Average of `timingShare` for a dancer of this level. */
export function expectedTimingShare(level: number): number {
  const spread = timingSpread(level);
  const steps = 60;
  let sum = 0;
  for (let i = 0; i < steps; i++) sum += timingShare(spread * lean((i + 0.5) / steps));
  return sum / steps;
}

export type TimingGrade = 'early' | 'on' | 'late';
export function timingGrade(offset: number): TimingGrade {
  if (Math.abs(offset) <= ON_BEAT) return 'on';
  return offset < 0 ? 'early' : 'late';
}
