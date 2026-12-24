import { footwork } from '../../dance/footwork';
import type { Arm } from '../../dance/pose';
import { ARMS, both } from '../../dance/poses';
import type { MoveDefinition } from './types';

/** Swung off-beat, as the band plays it: two thirds of the way to the next beat. */
const AND = 2 / 3;

const ON_HIP: Arm = [-6, 40, 85, 84];
/** Elbows in, hands up and open at shoulder height. */
const SNAP: Arm = [38, 22, -22, 108];
const LOW_OUT: Arm = [6, 48, 0, 16];

/** A spot on the floor measured from a dancer facing `face`: metres ahead of them, and to their left. */
const from = (face: number, ahead: number, left: number) => {
  const a = (face * Math.PI) / 180;
  return { x: ahead * Math.sin(a) + left * Math.cos(a), z: ahead * Math.cos(a) - left * Math.sin(a) };
};

/** Shoulders shaking against each other, six to a beat. */
const shimmy = (start: number, end: number, lean: (u: number) => number) =>
  Array.from({ length: Math.round((end - start) * 6) + 1 }, (_, i) => {
    const u = i / ((end - start) * 6);
    return { at: start + i / 6, spine: [lean(u), 0, i % 2 ? 17 : -17] as [number, number, number], head: [-lean(u) * 0.6, i % 2 ? -15 : 15, 0] as [number, number, number] };
  });

/**
 * Steps: grounded jazz that links the tricks together. Written as footfalls with `footwork`,
 * always on a beat or its swung "and", with the feet closing on the last beat.
 */
export const STEPS: readonly MoveDefinition[] = [
  {
    id: 'step-touch',
    name: 'Step touch',
    type: 'step',
    difficulty: 1,
    beats: 4,
    description: 'Step to the side, touch and snap, then back again.',
    animation: footwork({
      beats: 4,
      left: [{ at: 1, x: 0.5, out: 35 }],
      right: [{ at: 2, x: 0.33, z: 0.05, ball: 1, out: 20 }, { at: 3, x: -0.045, z: 0, out: 45 }],
      hips: [{ at: 1, x: 0.3, drop: 0.07 }, { at: 1.5, x: 0.4, drop: 0.03 }, { at: 2, x: 0.47, drop: 0.09 }, { at: 3, x: 0.08, drop: 0.07 }],
      body: [
        { at: 1, armL: [20, 62, 0, 20], armR: [30, 30, 40, 40], spine: [6, 6, 0] },
        { at: 1.6, armL: [40, 20, 20, 60], armR: [40, 20, 20, 60], spine: [4, 0, 0] },
        { at: 2, take: 0.3, ...both(SNAP), spine: [4, -16, 12], head: [0, 12, 12] },
        { at: 2.3, ...both(SNAP), spine: [4, -16, 12], head: [0, 12, 12] },
        { at: 3, armL: [30, 30, 40, 40], armR: [20, 62, 0, 20], spine: [6, -6, 0], head: [0, 0, 0] },
      ],
    }),
  },
  {
    id: 'ball-change',
    name: 'Ball change',
    type: 'step',
    difficulty: 1,
    beats: 4,
    description: 'Rock back onto the ball of one foot and forward again, on each side.',
    animation: footwork({
      beats: 4,
      left: [{ at: 1, ...from(32, 0.2, 0.05), out: 25 }, { at: 2, take: 0.3, lift: 0.05, out: 25, ...from(32, 0.2, 0.05) }, { at: 3 + AND, ...from(-32, -0.32, 0), ball: 1, out: 35 }],
      right: [{ at: 1 + AND, ...from(32, -0.32, 0), ball: 1, out: 35 }, { at: 3, x: -0.045, z: 0, out: 45 }],
      hips: [
        { at: 1, face: 32, ...from(32, 0.14, 0), drop: 0.09 },
        { at: 1 + AND, ...from(32, -0.12, 0), drop: 0.07 },
        { at: 2, take: 0.3, ...from(32, 0.15, 0), drop: 0.12 },
        { at: 3, face: -32, ...from(-32, 0.03, 0), drop: 0.08 },
        { at: 3 + AND, face: -32, ...from(-32, -0.1, 0), drop: 0.07 },
      ],
      body: [
        { at: 1, spine: [10, 0, -14], armL: [-22, 26, 0, 40], armR: [48, 14, 30, 60] },
        { at: 1 + AND, take: 0.4, spine: [-4, 0, 14], head: [-6, 0, 0], armL: [48, 14, 30, 60], armR: [-22, 26, 0, 40] },
        { at: 2, spine: [14, 0, -10], head: [-4, 0, 0], ...both([10, 55, 0, 30]) },
        { at: 3, spine: [10, 0, 14], head: [0, 0, 0], armL: [48, 14, 30, 60], armR: [-22, 26, 0, 40] },
        { at: 3 + AND, take: 0.4, spine: [-4, 0, -14], head: [-6, 0, 0], armL: [-22, 26, 0, 40], armR: [48, 14, 30, 60] },
      ],
    }),
  },
  {
    id: 'jazz-square',
    name: 'Jazz square',
    type: 'step',
    difficulty: 1,
    beats: 4,
    description: 'Cross over, back, side and close, drawing a box on the floor.',
    animation: footwork({
      beats: 4,
      right: [{ at: 1, x: 0.3, z: 0.3, out: 20, take: 0.6, lift: 0.12 }, { at: 3, x: -0.045, z: 0, out: 35, take: 0.6 }],
      left: [{ at: 2, x: 0.24, z: -0.26, out: 30, take: 0.55 }],
      hips: [{ at: 1, x: 0.17, z: 0.17, drop: 0.09 }, { at: 2, x: 0.21, z: -0.14, drop: 0.07 }, { at: 3, x: 0.02, z: -0.05, drop: 0.07 }],
      body: [
        { at: 1, spine: [8, 4, 24], head: [0, -14, 0], armL: [-14, 66, 0, 14], armR: [58, 16, 20, 30] },
        { at: 2, spine: [-4, 0, -8], head: [0, 0, 0], armL: [30, 56, 0, 24], armR: [30, 56, 0, 24] },
        { at: 3, spine: [4, -10, -14], head: [0, 8, 0], armL: [58, 16, 20, 30], armR: [0, 82, 0, 10] },
      ],
    }),
  },
  {
    id: 'grapevine',
    name: 'Grapevine',
    type: 'step',
    difficulty: 2,
    beats: 4,
    description: 'Side, behind, side, together, gliding across the floor.',
    animation: footwork({
      beats: 4,
      travel: 1.1,
      left: [{ at: 1, x: 0.52, take: 0.6 }, { at: 3, x: 1.145, take: 0.7 }],
      right: [{ at: 2, x: 0.68, z: -0.24, ball: 0.6, out: 30, take: 0.65 }],
      hips: [{ at: 1, x: 0.38, drop: 0.08 }, { at: 2, x: 0.62, z: -0.07, drop: 0.1 }, { at: 3, x: 1.03, drop: 0.07 }],
      body: [
        { at: 1, spine: [4, 6, 0], ...both([10, 78, 0, 10]) },
        { at: 2, spine: [6, 0, 26], head: [0, -20, 0], armL: [-10, 64, 0, 20], armR: [60, 10, 40, 50] },
        { at: 3, spine: [2, -8, -6], head: [0, 0, 0], ...both([12, 96, 0, 8]) },
        { at: 3.4, spine: [2, -6, 0], ...both([30, 70, 0, 30]) },
      ],
    }),
  },
  {
    id: 'hip-roll',
    name: 'Hip roll',
    type: 'step',
    difficulty: 2,
    beats: 4,
    description: 'Hands on hips, knees soft, hips drawing a big slow circle.',
    animation: footwork({
      beats: 4,
      left: [{ at: 1, x: 0.42, out: 40, take: 0.6 }],
      right: [],
      hips: [
        { at: 1, x: 0.32, drop: 0.1 },
        ...Array.from({ length: 12 }, (_, i) => {
          // Two times round: left, front, right, back.
          const a = ((i + 1) / 6) * 2 * Math.PI;
          return { at: 1 + (i + 1) / 6, x: 0.19 + 0.15 * Math.cos(a), z: 0.1 * Math.sin(a), drop: 0.11 };
        }),
        { at: 3.35, x: 0.34, drop: 0.1 },
      ],
      body: [
        { at: 1, ...both(ON_HIP), spine: [4, -18, 0], head: [0, 0, 8] },
        ...Array.from({ length: 12 }, (_, i) => {
          const a = ((i + 1) / 6) * 2 * Math.PI;
          return { at: 1 + (i + 1) / 6, ...both(ON_HIP), spine: [4 - 14 * Math.sin(a), -18 * Math.cos(a), 0] as [number, number, number], head: [8 * Math.sin(a), 0, 8 * Math.cos(a)] as [number, number, number] };
        }),
        { at: 3.35, ...both(ON_HIP), spine: [4, -18, 0], head: [0, 0, 8] },
      ],
    }),
  },
  {
    id: 'shimmy',
    name: 'Shoulder shimmy',
    type: 'step',
    difficulty: 2,
    beats: 4,
    description: 'Feet wide, leaning low, shoulders shaking all the way up.',
    animation: footwork({
      beats: 4,
      left: [{ at: 1, x: 0.4, out: 45, take: 0.6 }],
      right: [],
      hips: [{ at: 1, x: 0.18, z: -0.08, drop: 0.2 }, { at: 2, x: 0.18, z: -0.06, drop: 0.17 }, { at: 3, x: 0.18, drop: 0.06 }],
      body: [
        { at: 0.6, spine: [18, 0, 0], ...both([20, 50, 0, 30]) },
        ...shimmy(1, 3, (u) => 38 - 46 * u).map((k, i) => ({ ...k, ...both([34 - i * 1.5, 62 + i * 1.5, 0, 24]) })),
      ],
    }),
  },
  {
    id: 'kick-ball-change',
    name: 'Kick ball change',
    type: 'step',
    difficulty: 2,
    beats: 4,
    description: 'A sharp low kick, then a quick change of feet. Twice.',
    animation: footwork({
      beats: 4,
      left: [{ at: 2, take: 0.3, lift: 0.06 }, { at: 3.98, take: 0.3, lift: 0.06 }],
      right: [
        { at: 1, ...from(42, 0.66, -0.03), up: 0.4, ball: 2, out: 10, take: 0.5 },
        { at: 1 + AND, ...from(42, -0.24, -0.03), ball: 1, out: 35, take: 0.5 },
        { at: 3, ...from(42, 0.66, -0.03), up: 0.4, ball: 2, out: 10, take: 0.6 },
        { at: 3 + AND, x: -0.045, z: 0, ball: 1, out: 45, take: 0.5 },
      ],
      hips: [
        { at: 1, face: 42, x: 0.03, z: -0.03, drop: 0.05 },
        { at: 1 + AND, x: -0.03, z: -0.07, drop: 0.07 },
        { at: 2, x: 0.03, z: 0.03, drop: 0.1 },
        { at: 3, face: 42, x: 0.03, z: -0.03, drop: 0.05 },
        { at: 3 + AND, face: 15, x: 0, z: 0, drop: 0.05 },
      ],
      body: [
        { at: 1, take: 0.5, spine: [-8, 0, 12], armL: [66, 8, 0, 10], armR: [-20, 62, 0, 10] },
        { at: 1 + AND, spine: [10, 0, 0], ...both(LOW_OUT) },
        { at: 2, spine: [12, 0, -8], armL: [-10, 40, 0, 40], armR: [50, 10, 40, 70] },
        { at: 3, take: 0.5, spine: [-8, 0, 12], armL: [66, 8, 0, 10], armR: [-20, 62, 0, 10] },
        { at: 3 + AND, spine: [8, 0, 0], ...both(LOW_OUT) },
      ],
    }),
  },
  {
    id: 'pas-de-bourree',
    name: 'Pas de bourrée',
    type: 'step',
    difficulty: 3,
    beats: 4,
    description: 'Behind, side, front: three quick steps, up, up and down.',
    animation: footwork({
      beats: 4,
      travel: 0.75,
      right: [{ at: 1, x: 0.16, z: -0.2, ball: 1, out: 35, take: 0.6 }, { at: 2, x: 0.55, z: 0.2, out: 40, take: 0.5 }],
      left: [{ at: 1 + AND, x: 0.45, ball: 1, out: 35, take: 0.5 }, { at: 2.35, x: 0.4, z: -0.03, ball: 0.8, take: 0.3, lift: 0.01, out: 40 }, { at: 3, x: 0.795, z: 0, out: 45, take: 0.5 }],
      hips: [{ at: 0.4, x: -0.03, drop: 0.09 }, { at: 1, x: 0.12, z: -0.08, drop: -0.09 }, { at: 1 + AND, x: 0.33, z: -0.03, drop: -0.1 }, { at: 2, x: 0.47, z: 0.1, drop: 0.16 }, { at: 2.4, x: 0.5, z: 0.08, drop: 0.14 }, { at: 3, x: 0.7, drop: 0.03 }],
      body: [
        { at: 0.4, spine: [6, 8, 0], armL: ARMS.first, armR: ARMS.first },
        { at: 1, spine: [0, -8, -14], head: [0, 16, 6], armL: ARMS.first, armR: ARMS.second },
        { at: 1 + AND, spine: [-4, 0, 0], head: [0, 0, 0], armL: [110, 30, 60, 40], armR: [110, 30, 60, 40] },
        { at: 2, spine: [12, 8, 20], head: [0, -20, 0], armL: ARMS.second, armR: [62, 12, 60, 40] },
        { at: 3, spine: [-4, -6, 0], head: [-4, 0, 0], ...both([10, 100, 0, 8]) },
      ],
    }),
  },
  {
    id: 'body-roll',
    name: 'Body roll',
    type: 'step',
    difficulty: 3,
    beats: 4,
    description: 'Side on, a wave that runs from the head down through the hips.',
    animation: footwork({
      beats: 4,
      left: [{ at: 1, x: 0.2, z: 0.05, out: 5, take: 0.6 }],
      right: [{ at: 0.95, x: -0.16, z: -0.03, out: 12, take: 0.4, lift: 0.03 }],
      hips: [
        { at: 1, face: 68, x: -0.1, drop: 0.14 },
        { at: 1.6, face: 68, x: -0.12, drop: 0.11 },
        { at: 2.1, face: 68, x: 0.02, drop: 0.05 },
        { at: 2.6, face: 68, x: 0.15, drop: 0.08 },
        { at: 3, face: 68, x: 0.03, drop: 0.15 },
        { at: 3.8, face: 0, x: 0, drop: 0.03 },
      ],
      body: [
        { at: 1, spine: [42, 0, 0], head: [26, 0, 0], ...both([4, 10, 0, 18]) },
        { at: 1.6, spine: [12, 0, 0], head: [-34, 0, 0], ...both([-20, 14, 0, 16]) },
        { at: 2.1, spine: [-32, 0, 0], head: [-26, 0, 0], ...both([-34, 18, 0, 10]) },
        { at: 2.6, spine: [-14, 0, 0], head: [14, 0, 0], ...both([-6, 14, 0, 20]) },
        { at: 3, spine: [30, 0, 0], head: [22, 0, 0], ...both([26, 10, 0, 30]) },
      ],
    }),
  },
  {
    id: 'charleston',
    name: 'Charleston',
    type: 'step',
    difficulty: 3,
    beats: 4,
    description: 'Step, kick forward, step, tap behind, arms swinging against the legs.',
    animation: footwork({
      beats: 4,
      left: [{ at: 1, ...from(58, 0.16, 0.05), out: 20 }, { at: 3 + AND, ...from(58, -0.4, 0.02), ball: 1, out: 15, take: 0.6 }],
      right: [{ at: 2, ...from(58, 0.86, -0.03), up: 0.48, ball: 1.6, out: 8, take: 0.6 }, { at: 3, x: -0.045, z: 0, out: 45, take: 0.6 }],
      hips: [
        { at: 1, face: 58, ...from(58, 0.11, 0), drop: 0.1 },
        { at: 2, face: 58, ...from(58, 0.08, 0.02), drop: 0.06 },
        { at: 3, face: 58, ...from(58, 0, -0.02), drop: 0.13 },
        { at: 3 + AND, face: 35, ...from(58, 0.04, -0.02), drop: 0.11 },
      ],
      body: [
        { at: 1, spine: [16, 0, 12], armL: [-46, 14, 0, 14], armR: [68, 8, 0, 24] },
        { at: 2, spine: [-10, 0, -18], head: [4, 10, 0], armL: [96, 4, 0, 10], armR: [-46, 20, 0, 10] },
        { at: 3, spine: [14, 0, 0], head: [0, 0, 0], ...both([16, 40, 0, 40]) },
        { at: 3 + AND, spine: [26, 0, 14], head: [-14, 0, 0], armL: [-40, 14, 0, 10], armR: [80, 6, 0, 10] },
      ],
    }),
  },
];
