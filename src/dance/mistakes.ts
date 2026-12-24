import { plant } from './plant';
import { AT, blend, flatten, mirror, smooth, type FlatPose } from './pose';
import { NEUTRAL } from './poses';

/** Which way they tip: 1 is the dancer's left. */
export type Side = 1 | -1;
const sided = (pose: FlatPose) => ({ 1: pose, [-1]: mirror(pose.slice()) }) as Record<Side, FlatPose>;

/** Sat down hard, leaning back on the hands. */
export const FALLEN_BACK = sided(flatten({
  ...NEUTRAL,
  spine: [-22, 0, 0],
  head: [26, 0, 6],
  armL: [-26, 26, 0, 6],
  armR: [-26, 26, 0, 6],
  legL: [132, 10, 15, 87, 0],
  legR: [91, 16, 15, 4, 1.4],
  over: [0, 0],
}));

/** Down on hands and knees. */
export const FALLEN_FORWARD = sided(flatten({
  ...NEUTRAL,
  spine: [80, 0, 0],
  head: [-20, 0, 0],
  armL: [76, 12, 0, 10],
  armR: [76, 12, 0, 10],
  legL: [6, 6, 5, 92, 2],
  legR: [-4, 6, 5, 82, 2],
  over: [0, 0],
}));

const LURCH = flatten({
  ...NEUTRAL,
  spine: [44, 10, 0],
  head: [-24, 0, 0],
  armL: [70, 72, 0, 20],
  armR: [-20, 88, 0, 20],
  legL: plant(0.64, 0.3, 0.05, 15),
  legR: plant(0.64, -0.3, 0.03, 25, 1),
  over: [0.5, 0.5],
});

/** The wobble starts a little before the landing or balance it spoils. */
export const WOBBLE_LEAD = 0.25;
const WOBBLE_BEATS = 1.9;

/** Tips from side to side with the arms paddling for balance. */
export function applyWobble(pose: FlatPose, since: number, side: Side): void {
  if (since <= 0 || since >= WOBBLE_BEATS) return;
  const strength = Math.sin((Math.PI * since) / WOBBLE_BEATS);
  const sway = Math.sin(since * Math.PI * 2.1) * side * strength;
  pose[AT.lean + 1] += 13 * sway;
  pose[AT.spine + 1] -= 24 * sway;
  pose[AT.head + 2] -= 10 * sway;
  for (const [arm, sign] of [
    [AT.armL, 1],
    [AT.armR, -1],
  ] as const) {
    const out = 88 + sign * 42 * sway;
    pose[arm] += (12 - pose[arm]) * strength;
    pose[arm + 1] += (out - pose[arm + 1]) * strength;
    pose[arm + 2] *= 1 - strength;
    pose[arm + 3] += (14 - pose[arm + 3]) * strength;
  }
}

const LURCHES = sided(LURCH);
const STUMBLE_BEATS = 2;

/** Pitches forward into a lunge with the arms windmilling. Returns metres lurched forward. */
export function applyStumble(pose: FlatPose, since: number, side: Side, lean: number): number {
  if (since <= 0 || since >= STUMBLE_BEATS) return 0;
  const amount = smooth(since / 0.4) * (1 - smooth((since - 1.1) / (STUMBLE_BEATS - 1.1)));
  blend(pose, pose, LURCHES[side], amount * 0.95);
  const wheel = Math.sin(since * Math.PI * 2.4) * amount;
  pose[AT.armL] += 50 * wheel * side;
  pose[AT.armR] -= 50 * wheel * side;
  pose[AT.spine + 1] += 10 * wheel * side;
  pose[AT.spine] += 45 * lean * amount;
  return 0.3 * amount;
}
