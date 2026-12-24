/**
 * A pose is a plain list of joint angles in degrees, so it can be written by hand,
 * blended and tested without any 3D code.
 *
 * Directions are from the dancer's point of view. "Out" is away from the body's
 * centre line, so the same numbers work for the left and right limbs.
 */
export interface Pose {
  /** Tips the whole body, legs included: [forwards, towards the dancer's left]. */
  lean: [number, number];
  /** Bends the torso only: [forwards, towards the left, twist to the left]. */
  spine: [number, number, number];
  /** [nod down, turn left, tilt left]. */
  head: [number, number, number];
  /** [raise forwards, raise out, rotate inwards, elbow bend]. 0 is hanging straight down. */
  armL: Arm;
  armR: Arm;
  /**
   * [raise forwards (negative is back), raise out, turnout, knee bend, foot].
   * Foot: 0 flat on the floor, 1 on the ball of the foot, 2 pointed in line with the shin.
   */
  legL: Leg;
  legR: Leg;
  /**
   * Which feet the dancer balances over: [left, right]. [0.5, 0.5] centres the body between
   * the feet, [1, 0] stands and turns on the left foot, [0, 0] follows the hips (for the air).
   */
  over: [number, number];
}
export type Arm = [number, number, number, number];
export type Leg = [number, number, number, number, number];

export const PARTS = ['lean', 'spine', 'head', 'armL', 'armR', 'legL', 'legR', 'over'] as const;
const SIZES: Record<(typeof PARTS)[number], number> = { lean: 2, spine: 3, head: 3, armL: 4, armR: 4, legL: 5, legR: 5, over: 2 };

const OFFSETS = {} as Record<(typeof PARTS)[number], number>;
let size = 0;
for (const part of PARTS) {
  OFFSETS[part] = size;
  size += SIZES[part];
}
/** Offsets of each part in a flattened pose. */
export const AT: Readonly<Record<(typeof PARTS)[number], number>> = OFFSETS;
export const POSE_SIZE = size;

export type FlatPose = Float64Array;

export function flatten(pose: Pose): FlatPose {
  const flat = new Float64Array(POSE_SIZE);
  for (const part of PARTS) flat.set(pose[part], AT[part]);
  return flat;
}

export function blend(out: FlatPose, a: FlatPose, b: FlatPose, amount: number): FlatPose {
  for (let i = 0; i < POSE_SIZE; i++) out[i] = a[i] + (b[i] - a[i]) * amount;
  return out;
}

/** Swaps left and right in place, giving the true mirror image of the pose. */
export function mirror(p: FlatPose): FlatPose {
  for (const [l, r, n] of [
    [AT.armL, AT.armR, 4],
    [AT.legL, AT.legR, 5],
    [AT.over, AT.over + 1, 1],
  ] as const) {
    for (let i = 0; i < n; i++) {
      const keep = p[l + i];
      p[l + i] = p[r + i];
      p[r + i] = keep;
    }
  }
  for (const i of [AT.lean + 1, AT.spine + 1, AT.spine + 2, AT.head + 1, AT.head + 2]) p[i] = -p[i];
  return p;
}

export const smooth = (x: number): number => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};
