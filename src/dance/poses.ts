import { plant } from './plant';
import type { Arm, Leg, Pose } from './pose';

/** Shared building blocks for moves. Arms are named as in a ballet class. */
export const ARMS = {
  low: [18, 14, 55, 30],
  first: [62, 12, 80, 62],
  second: [14, 80, 0, 18],
  fifth: [158, 16, 85, 48],
  high: [168, 22, 0, 4],
  front: [92, 4, 0, 4],
  back: [-22, 62, 0, 6],
  down: [0, 5, 0, 3],
} satisfies Record<string, Arm>;

/** Standing heights for `plant`: hips above ankles, in metres. */
export const STRAIGHT = 0.828;
export const PLIE = 0.7;
export const DEEP = 0.58;

export const LEGS = {
  /** Heels together, toes out. */
  first: plant(STRAIGHT, 0, -0.045, 45),
  /** The same on the balls of the feet. */
  rise: plant(STRAIGHT, 0, -0.05, 40, 1),
  plie: plant(PLIE, 0, -0.045, 50),
  /** Straight supporting leg, on the ball of the foot. */
  support: plant(STRAIGHT, 0, -0.07, 30, 1),
  /** Supporting leg, bent and flat. */
  bent: plant(PLIE + 0.03, 0, -0.07, 35),
  /** Foot drawn up to the knee, knee opened to the side. */
  passe: [38, 68, 72, 131, 2],
  /** Hanging long and pointed in the air. */
  long: [0, 2, 25, 0, 2],
} satisfies Record<string, Leg>;

export const NEUTRAL: Pose = {
  lean: [0, 0],
  spine: [0, 0, 0],
  head: [0, 0, 0],
  armL: ARMS.low,
  armR: ARMS.low,
  legL: LEGS.first,
  legR: LEGS.first,
  over: [0.5, 0.5],
};

export const both = (arm: Arm) => ({ armL: arm, armR: arm });
export const legs = (leg: Leg) => ({ legL: leg, legR: leg });

/** Tips the body forwards from the hips while keeping the legs where they are. */
export function tilt(angle: number, legL: Leg, legR: Leg): Pick<Pose, 'lean' | 'legL' | 'legR'> {
  const keep = (leg: Leg): Leg => [leg[0] + angle, leg[1], leg[2], leg[3], leg[4]];
  return { lean: [angle, 0], legL: keep(legL), legR: keep(legR) };
}

export const ON_LEFT: [number, number] = [1, 0];
export const ON_RIGHT: [number, number] = [0, 1];
export const IN_AIR: [number, number] = [0, 0];
