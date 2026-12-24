import type { Hop, Key, MoveAnimation } from '../../dance/clip';
import { plant } from '../../dance/plant';
import type { Leg, Pose } from '../../dance/pose';
import { ARMS, both, IN_AIR, LEGS, legs, PLIE, STRAIGHT } from '../../dance/poses';
import type { MoveDefinition } from './types';

/** The shape big jumps share: bend, spring from both feet, land on both feet, bend. */
function jump(options: {
  hop: Hop;
  /** Shapes in the air. */
  air: readonly Key[];
  facing?: number;
  /** Feet parallel rather than turned out. */
  parallel?: boolean;
  prep?: Partial<Pose>;
  takeOff?: Partial<Pose>;
  landing?: Partial<Pose> & { turn?: number };
}): MoveAnimation {
  const { hop, parallel } = options;
  const turnout = parallel ? 8 : 42;
  const foot = (height: number, rise: number) => legs(plant(height, 0, parallel ? -0.01 : -0.045, turnout, rise));
  return {
    facing: options.facing,
    hops: [hop],
    keys: [
      { at: hop.from - 0.4, ...foot(PLIE - 0.05, 0), spine: [parallel ? 22 : 4, 0, 0], ...both(parallel ? [-35, 12, 0, 8] : ARMS.low), ...options.prep },
      { at: hop.from, ...foot(STRAIGHT, 1), ...both(ARMS.first), ...options.takeOff },
      ...options.air,
      { at: hop.to, ...foot(STRAIGHT - 0.01, 1), ...both(ARMS.second), ...options.landing },
      { at: hop.to + 0.35, ...foot(PLIE - 0.04, 0), spine: [parallel ? 18 : 5, 0, 0], ...both([30, 50, 20, 25]), ...options.landing },
    ],
  };
}

const bend = (at: number, pose: Partial<Key> = {}): Key => ({ at, ...legs(LEGS.plie), ...pose });
const push = (at: number, pose: Partial<Key> = {}): Key => ({ at, ...legs(LEGS.rise), ...pose });

/** Fifth position: one foot close in front of the other. */
const fifth = (at: number, leftInFront: boolean, height: number, foot: number): Key => ({
  at,
  legL: plant(height, leftInFront ? 0.06 : -0.06, -0.075, 45, foot),
  legR: plant(height, leftInFront ? -0.06 : 0.06, -0.075, 45, foot),
});
const scissor = (at: number, leftForward: number, out: number): Key => ({
  at,
  over: IN_AIR,
  legL: [leftForward, out, 45, 0, 2],
  legR: [-leftForward, out, 45, 0, 2],
});

const wide = (height: number, foot: number): Leg => plant(height, 0, 0.24, 50, foot);

export const JUMPS: readonly MoveDefinition[] = [
  {
    id: 'saute',
    name: 'Sauté',
    type: 'jump',
    difficulty: 1,
    beats: 4,
    description: 'Two simple springs, legs long and toes pointed.',
    animation: {
      hops: [
        { from: 0.8, to: 1.6, height: 0.24 },
        { from: 2.1, to: 2.9, height: 0.24 },
      ],
      keys: [
        bend(0.5),
        push(0.8),
        { at: 1.2, over: IN_AIR, ...legs([0, 7, 40, 0, 2]) },
        push(1.6),
        bend(1.85),
        push(2.1),
        { at: 2.5, over: IN_AIR, ...legs([0, 7, 40, 0, 2]) },
        push(2.9),
        bend(3.2),
      ],
    },
  },
  {
    id: 'changement',
    name: 'Changement',
    type: 'jump',
    difficulty: 2,
    beats: 4,
    description: 'The feet swap front and back in the air, twice.',
    animation: {
      facing: 28,
      hops: [
        { from: 0.95, to: 1.7, height: 0.27 },
        { from: 2.2, to: 2.95, height: 0.27 },
      ],
      keys: [
        { ...fifth(0.6, true, PLIE, 0), ...both([35, 25, 60, 45]) },
        { ...fifth(0.95, true, STRAIGHT, 1), ...both([35, 25, 60, 45]) },
        { ...scissor(1.18, 12, 7), ...both([35, 25, 60, 45]) },
        { ...scissor(1.47, -12, 7), ...both([35, 25, 60, 45]) },
        { ...fifth(1.7, false, STRAIGHT, 1), ...both([35, 25, 60, 45]) },
        { ...fifth(1.95, false, PLIE, 0), ...both([35, 25, 60, 45]) },
        { ...fifth(2.2, false, STRAIGHT, 1), ...both([35, 25, 60, 45]) },
        { ...scissor(2.43, -12, 7), ...both([35, 25, 60, 45]) },
        { ...scissor(2.72, 12, 7), ...both([35, 25, 60, 45]) },
        { ...fifth(2.95, true, STRAIGHT, 1), ...both([35, 25, 60, 45]) },
        { ...fifth(3.25, true, PLIE, 0), ...both([35, 25, 60, 45]) },
      ],
    },
  },
  {
    id: 'echappe',
    name: 'Échappé sauté',
    type: 'jump',
    difficulty: 3,
    beats: 4,
    description: 'Feet escape to a wide plié, then spring back together.',
    animation: {
      hops: [
        { from: 0.8, to: 1.5, height: 0.24 },
        { from: 2.2, to: 2.9, height: 0.24 },
      ],
      keys: [
        bend(0.5),
        push(0.8),
        { at: 1.15, over: IN_AIR, ...legs([0, 14, 45, 0, 2]), ...both([40, 45, 40, 30]) },
        { at: 1.5, ...legs(wide(0.77, 1)), ...both(ARMS.second) },
        { at: 1.85, ...legs(wide(0.56, 0)), ...both(ARMS.second) },
        { at: 2.2, ...legs(wide(0.78, 1)), ...both(ARMS.second) },
        { at: 2.55, over: IN_AIR, ...legs([0, 10, 45, 0, 2]), ...both([40, 45, 40, 30]) },
        push(2.9),
        bend(3.2),
      ],
    },
  },
  {
    id: 'star-jump',
    name: 'Star jump',
    type: 'jump',
    difficulty: 4,
    beats: 4,
    description: 'Arms and legs burst out into a big X.',
    animation: jump({
      hop: { from: 1.15, to: 2.25, height: 0.38 },
      takeOff: both([60, 50, 30, 40]),
      landing: both([20, 60, 0, 15]),
      air: [{ at: 1.7, over: IN_AIR, ...legs([0, 42, 45, 0, 2]), ...both([20, 134, 0, 2]), head: [-8, 0, 0] }],
    }),
  },
  {
    id: 'tuck-jump',
    name: 'Tuck jump',
    type: 'jump',
    difficulty: 5,
    beats: 4,
    description: 'Knees snap up to the chest, hands to the shins.',
    animation: jump({
      hop: { from: 1.15, to: 2.35, height: 0.46 },
      facing: 45,
      parallel: true,
      takeOff: both([140, 10, 0, 10]),
      landing: both([70, 25, 0, 20]),
      air: [
        { at: 1.6, over: IN_AIR, ...legs([112, 3, 5, 132, 2]), ...both([62, 14, 14, 30]), spine: [22, 0, 0] },
        { at: 1.9, over: IN_AIR, ...legs([112, 3, 5, 132, 2]), ...both([62, 14, 14, 30]), spine: [22, 0, 0] },
      ],
    }),
  },
  {
    id: 'entrechat',
    name: 'Entrechat quatre',
    type: 'jump',
    difficulty: 6,
    beats: 4,
    description: 'Straight legs flutter and beat before landing.',
    animation: {
      facing: 28,
      hops: [{ from: 1.05, to: 2.25, height: 0.42 }],
      keys: [
        { ...fifth(0.65, true, PLIE - 0.04, 0), ...both(ARMS.low) },
        { ...fifth(1.05, true, STRAIGHT, 1), ...both(ARMS.first) },
        { ...scissor(1.22, 6, 13), ...both(ARMS.second) },
        { ...scissor(1.38, -15, 3), ...both(ARMS.second) },
        { ...scissor(1.52, 0, 14), ...both(ARMS.second) },
        { ...scissor(1.66, 15, 3), ...both(ARMS.second) },
        { ...scissor(1.8, 0, 14), ...both(ARMS.second) },
        { ...scissor(1.94, -15, 3), ...both(ARMS.second) },
        { ...scissor(2.08, 0, 13), ...both(ARMS.second) },
        { ...fifth(2.25, true, STRAIGHT, 1), ...both(ARMS.second) },
        { ...fifth(2.6, true, PLIE - 0.02, 0), ...both([30, 50, 20, 25]) },
      ],
    },
  },
  {
    id: 'toe-touch',
    name: 'Toe touch',
    type: 'jump',
    difficulty: 7,
    beats: 4,
    description: 'Legs fly wide and high, hands reach for the toes.',
    animation: jump({
      hop: { from: 1.15, to: 2.45, height: 0.52 },
      takeOff: both([150, 30, 0, 6]),
      landing: both([40, 50, 0, 15]),
      air: [
        { at: 1.8, over: IN_AIR, ...legs([52, 88, 50, 0, 2]), ...both([48, 66, 0, 2]), spine: [16, 0, 0], head: [-10, 0, 0] },
      ],
    }),
  },
  {
    id: 'pike-jump',
    name: 'Pike jump',
    type: 'jump',
    difficulty: 8,
    beats: 4,
    description: 'Folds in half, legs straight out in front.',
    animation: jump({
      hop: { from: 1.15, to: 2.5, height: 0.56 },
      facing: 60,
      parallel: true,
      takeOff: both([165, 8, 0, 4]),
      landing: both([80, 20, 0, 12]),
      air: [
        { at: 1.65, over: IN_AIR, ...legs([92, 1, 0, 0, 2]), ...both([72, 6, 0, 2]), spine: [34, 0, 0], head: [-14, 0, 0] },
        { at: 1.95, over: IN_AIR, ...legs([95, 1, 0, 0, 2]), ...both([72, 6, 0, 2]), spine: [38, 0, 0], head: [-14, 0, 0] },
      ],
    }),
  },
  {
    id: 'tour-en-lair',
    name: "Tour en l'air",
    type: 'jump',
    difficulty: 9,
    beats: 4,
    description: 'Straight up like a pencil with two full turns.',
    animation: {
      ...jump({
        hop: { from: 1.15, to: 2.45, height: 0.56 },
        prep: { armL: ARMS.second, armR: ARMS.first, spine: [0, 0, 8] },
        landing: { turn: -720, ...both([40, 60, 30, 30]) },
        air: [
          { at: 1.4, turn: -130, over: IN_AIR, ...legs([0, -4, 30, 0, 2]), ...both(ARMS.first) },
          { at: 2.15, turn: -590, over: IN_AIR, ...legs([0, -4, 30, 0, 2]), ...both(ARMS.first) },
        ],
      }),
      spot: true,
    },
  },
  {
    id: 'ring-jump',
    name: 'Ring jump',
    type: 'jump',
    difficulty: 10,
    beats: 4,
    description: 'Back arched, head thrown back, foot curling up to meet it.',
    animation: jump({
      hop: { from: 1.15, to: 2.55, height: 0.6 },
      facing: 72,
      prep: both(ARMS.first),
      takeOff: both([110, 20, 20, 20]),
      landing: both([60, 50, 10, 15]),
      air: [
        { at: 1.72, over: IN_AIR, legL: [62, 4, 20, 0, 2], legR: [-92, 6, 25, 98, 2], ...both([172, 30, 0, 4]), spine: [-42, 0, 0], head: [-42, 0, 0] },
        { at: 2.0, over: IN_AIR, legL: [62, 4, 20, 0, 2], legR: [-95, 6, 25, 102, 2], ...both([172, 30, 0, 4]), spine: [-44, 0, 0], head: [-44, 0, 0] },
      ],
    }),
  },
];
