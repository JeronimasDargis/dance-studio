import type { Spot } from './formation';
import { AT, smooth, type FlatPose } from './pose';

/** Beats a confused dancer stands looking for help before they start to copy, when the move before leaves them time. */
const LOST = 0.9;
/** The shortest they ever stand still for, however rushed they are. */
const LEAST_LOST = 0.35;
/** How fast they get back to their feet, or through the end of the last move, before stopping to look again. */
const HURRY = 1.8;

/** A moment on a dancer's own clock: how late they are at a beat of the music. */
export interface Lateness {
  beat: number;
  late: number;
  /** Gets here from the moment before at one steady speed, which can be a standstill, rather than gliding. */
  steady?: boolean;
}

/** They get to the start of the move, stop, and only set off once they are `late`. */
export function hesitate(start: number, late: number, before: Lateness): Lateness[] {
  const arrives = before.beat + (start - (before.beat - before.late)) / HURRY;
  const stops = Math.min(start + late - LEAST_LOST, Math.max(start + late - LOST, arrives));
  return [
    { beat: stops, late: stops - start, steady: before.late > stops - start },
    { beat: start + late, late, steady: true },
  ];
}

/** Which way a dancer looks for help, in degrees to their left: towards the nearest who knows the move, or else the nearest at all. */
export function whereToLook(spots: readonly Spot[], dancer: number, confused: readonly boolean[]): number | null {
  const from = spots[dancer];
  const others = spots.map((s, i) => ({ i, dx: s.x - from.x, dz: s.z - from.z })).filter(({ i }) => i !== dancer);
  const nearest = (list: typeof others) => list.sort((a, b) => Math.hypot(a.dx, a.dz) - Math.hypot(b.dx, b.dz))[0];
  const found = nearest(others.filter(({ i }) => !confused[i])) ?? nearest(others);
  return found ? (Math.atan2(found.dx, found.dz) * 180) / Math.PI : null;
}

/** Scratching their head with one hand, the other turned out in a half shrug: [raise forwards, out, rotate in, elbow]. */
const TO_HEAD = [50, 102, -45, 122] as const;
const SHRUG = [26, 34, -58, 78] as const;

/**
 * Lost, looking to the others and copying them by halves. Goes on top of the move, which the dancer is late for.
 *
 * @param lost 1 while they stand looking for help, falling to 0 as they set off
 * @param copying 1 while they copy the move, 0 before and after
 * @param look where help is, in degrees to their left, or null for a dancer on their own
 * @param air 1 at the top of a jump or leap
 */
export function applyConfusion(pose: FlatPose, lost: number, copying: number, look: number | null, air: number, beats: number, side: 1 | -1): void {
  // Copying is half-hearted: arms not lifted all the way, legs not opened all the way in the air.
  if (copying > 0) {
    for (const arm of [AT.armL, AT.armR]) {
      pose[arm] += (24 - pose[arm]) * 0.45 * copying;
      pose[arm + 1] += (24 - pose[arm + 1]) * 0.45 * copying;
      pose[arm + 3] += (42 - pose[arm + 3]) * 0.45 * copying;
    }
    for (const leg of [AT.legL, AT.legR]) {
      pose[leg] *= 1 - 0.3 * copying * air;
      pose[leg + 1] *= 1 - 0.3 * copying * air;
    }
  }
  if (lost > 0) {
    const [head, other] = side > 0 ? [AT.armR, AT.armL] : [AT.armL, AT.armR];
    const scratch = 6 * Math.sin(beats * Math.PI * 4);
    TO_HEAD.forEach((angle, i) => (pose[head + i] += (angle + (i === 3 ? scratch : 0) - pose[head + i]) * lost));
    SHRUG.forEach((angle, i) => (pose[other + i] += (angle - pose[other + i]) * lost));
  }
  // Eyes on whoever they are following. Someone alone has nobody to follow, so they look about and down at their feet.
  const watching = Math.max(lost, 0.55 * copying);
  const sweep = Math.sin(beats * Math.PI * 0.9);
  const turn = look === null ? 48 * sweep * side : Math.max(-68, Math.min(68, look)) + 10 * sweep;
  pose[AT.head + 1] += (turn - pose[AT.head + 1]) * watching;
  pose[AT.head] += ((look === null ? 20 : 6) - pose[AT.head]) * watching;
  pose[AT.head + 2] += (9 * side - pose[AT.head + 2]) * lost;
  pose[AT.spine + 2] += (turn * 0.2 - pose[AT.spine + 2]) * lost;
  pose[AT.spine] += 5 * lost;
}

/** Rises and falls smoothly between two pairs of beats. */
export const between = (beat: number, from: number, full: number, fades: number, gone: number): number => smooth((beat - from) / (full - from)) * (1 - smooth((beat - fades) / (gone - fades)));
