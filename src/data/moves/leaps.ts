import type { Hop, Key, MoveAnimation } from '../../dance/clip';
import type { FlawSettings } from '../../dance/flaws';
import { plant } from '../../dance/plant';
import type { Arm, Leg, Pose } from '../../dance/pose';
import { ARMS, both, IN_AIR, LEGS, legs, ON_LEFT, ON_RIGHT, PLIE, STRAIGHT } from '../../dance/poses';
import type { MoveDefinition } from './types';

/**
 * The shape most leaps share: step onto the left foot, push off, land on one foot and close.
 * Each leap supplies its own shapes in the air.
 */
function leap(options: {
  hop: Hop;
  /** Distance covered in metres. */
  go: number;
  /** Shapes in the air. */
  air: readonly Key[];
  landOn: 'left' | 'right';
  /** Free leg on landing. */
  trail?: Leg;
  /** The swinging right leg as the left one pushes off. */
  kick?: Leg;
  push?: Partial<Pose>;
  landing?: Partial<Pose> & { turn?: number };
  facing?: number;
  /** Total rotation by the end, if the dancer is still turning when they land. */
  endTurn?: number;
  flaw?: FlawSettings;
}): MoveAnimation {
  const { hop, go, landOn } = options;
  const trail = options.trail ?? [-48, 6, 35, 12, 2];
  const land = (at: number, leg: Leg, free: Leg): Key => ({
    at,
    go,
    over: landOn === 'left' ? ON_LEFT : ON_RIGHT,
    legL: landOn === 'left' ? leg : free,
    legR: landOn === 'left' ? free : leg,
    ...both(ARMS.second),
    ...options.landing,
  });
  return {
    facing: options.facing ?? 90,
    flaw: options.flaw,
    hops: [hop],
    keys: [
      { at: hop.from - 0.75, go: 0.2, legL: plant(0.77, 0.2, -0.05, 20), legR: plant(0.77, -0.2, -0.05, 20, 0.6), ...both([20, 40, 10, 20]) },
      { at: hop.from - 0.3, go: 0.4, over: ON_LEFT, legL: plant(PLIE, 0.02, -0.07, 20), legR: [-22, 4, 20, 40, 2], spine: [10, 0, 0], ...both([-20, 18, 0, 12]) },
      { at: hop.from, go: 0.4, over: ON_LEFT, legL: plant(0.8, -0.17, -0.06, 20, 1), legR: options.kick ?? [48, 4, 20, 10, 2], ...both([45, 40, 0, 10]), ...options.push },
      ...options.air,
      land(hop.to, plant(0.79, 0.14, -0.06, 25, 0.9), trail),
      land(hop.to + 0.3, plant(PLIE - 0.02, 0.04, -0.06, 30), trail),
      { ...land(hop.to + 0.65, plant(0.81, 0, -0.05, 40), plant(0.79, -0.1, -0.05, 40, 0.8)), over: [0.5, 0.5], turn: options.endTurn ?? options.landing?.turn },
    ],
  };
}

const splitFront: Leg = [88, 4, 25, 0, 2];
const splitBack: Leg = [-86, 4, 35, 0, 2];
const ARABESQUE_ARMS: { armL: Arm; armR: Arm } = { armL: ARMS.front, armR: [10, 88, 0, 6] };

const gallop = (at: number, go: number, together: boolean): Key =>
  together
    ? { at, go, over: IN_AIR, ...legs([0, 0, 40, 0, 2]), ...both(ARMS.second) }
    : { at, go, legL: plant(0.72, 0.24, -0.04, 35), legR: plant(0.72, -0.24, -0.04, 45), ...both([20, 66, 0, 18]), spine: [4, 0, 0] };

export const LEAPS: readonly MoveDefinition[] = [
  {
    id: 'chasse',
    name: 'Chassé',
    type: 'leap',
    difficulty: 1,
    beats: 4,
    description: 'Two gliding gallops, one foot chasing the other.',
    animation: {
      facing: 90,
      crux: 3,
      hops: [
        { from: 1.4, to: 2, height: 0.13 },
        { from: 2.4, to: 3, height: 0.13 },
      ],
      keys: [
        gallop(1, 0.24, false),
        { ...gallop(1.4, 0.5, true), over: [0.6, 0.4], ...legs(plant(STRAIGHT, 0, -0.05, 40, 1)) },
        gallop(1.7, 0.78, true),
        gallop(2, 1.05, false),
        gallop(2.15, 1.05, false),
        { ...gallop(2.4, 1.32, true), over: [0.6, 0.4], ...legs(plant(STRAIGHT, 0, -0.05, 40, 1)) },
        gallop(2.7, 1.6, true),
        gallop(3, 1.86, false),
        gallop(3.2, 1.86, false),
      ],
    },
  },
  {
    id: 'pas-de-chat',
    name: 'Pas de chat',
    type: 'leap',
    difficulty: 2,
    beats: 4,
    description: 'The step of the cat: a sideways spring with both knees up.',
    animation: {
      facing: 0,
      hops: [{ from: 1.9, to: 3, height: 0.3 }],
      keys: [
        { at: 1.3, ...legs(LEGS.plie), armL: ARMS.second, armR: ARMS.first },
        { at: 1.9, go: 0.1, over: ON_RIGHT, legR: plant(0.8, 0, 0.12, 45, 1), legL: [40, 52, 62, 100, 2], armL: ARMS.second, armR: ARMS.first },
        { at: 2.4, go: 0.75, over: IN_AIR, legL: [48, 62, 66, 118, 2], legR: [48, 62, 66, 118, 2], armL: ARMS.second, armR: ARMS.first },
        { at: 3, go: 1.3, over: ON_LEFT, legL: plant(0.79, 0, 0.1, 45, 0.9), legR: [40, 48, 62, 92, 2], armL: ARMS.second, armR: ARMS.first },
        { at: 3.35, go: 1.3, over: [0.6, 0.4], ...legs(LEGS.plie), armL: ARMS.second, armR: ARMS.first },
      ],
    },
  },
  {
    id: 'hitch-kick',
    name: 'Hitch kick',
    type: 'leap',
    difficulty: 3,
    beats: 4,
    description: 'Legs scissor in front, one high kick after the other.',
    animation: leap({
      hop: { from: 1.8, to: 3, height: 0.36 },
      go: 1.9,
      landOn: 'right',
      trail: [58, 4, 20, 0, 2],
      kick: [70, 4, 15, 0, 2],
      push: both([30, 60, 0, 10]),
      landing: { ...both([30, 95, 0, 8]), spine: [-6, 0, 0] },
      air: [
        { at: 2.1, go: 0.95, over: IN_AIR, legR: [98, 4, 15, 0, 2], legL: [2, 2, 15, 15, 2], ...both([30, 95, 0, 8]), spine: [-12, 0, 0] },
        { at: 2.6, go: 1.5, over: IN_AIR, legR: [28, 2, 15, 5, 2], legL: [100, 4, 15, 0, 2], ...both([30, 100, 0, 8]), spine: [-12, 0, 0] },
      ],
    }),
  },
  {
    id: 'sissonne',
    name: 'Sissonne',
    type: 'leap',
    difficulty: 4,
    beats: 4,
    description: 'Springs from two feet, opens like scissors, lands on one.',
    animation: {
      flaw: { falls: 'ahead' },
      facing: 65,
      hops: [{ from: 1.05, to: 2, height: 0.3 }],
      keys: [
        { at: 0.65, legL: plant(PLIE - 0.02, 0.05, -0.06, 45), legR: plant(PLIE - 0.02, -0.05, -0.06, 45), ...both(ARMS.first) },
        { at: 1.05, go: 0.15, legL: plant(0.81, -0.1, -0.06, 40, 1), legR: plant(0.81, -0.16, -0.06, 40, 1), ...both([80, 30, 30, 20]) },
        { at: 1.5, go: 0.8, over: IN_AIR, legL: [44, 6, 40, 0, 2], legR: [-62, 6, 45, 0, 2], ...ARABESQUE_ARMS, spine: [-8, 0, 0], head: [-8, 0, 0] },
        { at: 2, go: 1.4, over: ON_LEFT, legL: plant(0.79, 0.12, -0.06, 35, 0.9), legR: [-66, 6, 45, 0, 2], ...ARABESQUE_ARMS, spine: [2, 0, 0], head: [-8, 0, 0] },
        { at: 2.65, go: 1.4, over: ON_LEFT, legL: plant(PLIE + 0.02, 0.02, -0.06, 35), legR: [-62, 6, 45, 0, 2], ...ARABESQUE_ARMS, spine: [8, 0, 0], head: [-10, 0, 0] },
        { at: 3.25, go: 1.4, legL: plant(0.79, 0.04, -0.05, 45), legR: plant(0.79, -0.04, -0.05, 45, 0.5), ...both([40, 40, 30, 20]) },
      ],
    },
  },
  {
    id: 'stag-leap',
    name: 'Stag leap',
    type: 'leap',
    difficulty: 5,
    beats: 4,
    description: 'Front leg folded, back leg long, arms thrown high.',
    animation: leap({
      hop: { from: 1.8, to: 3, height: 0.42 },
      go: 2.2,
      landOn: 'right',
      kick: [60, 4, 15, 70, 2],
      push: both([110, 30, 0, 10]),
      landing: both([120, 50, 0, 10]),
      air: [
        { at: 2.2, go: 1.1, over: IN_AIR, legR: [98, 4, 10, 128, 2], legL: [-74, 4, 30, 0, 2], ...both([150, 34, 0, 4]), spine: [-12, 0, 0], head: [-10, 0, 0] },
        { at: 2.55, go: 1.55, over: IN_AIR, legR: [96, 4, 10, 124, 2], legL: [-82, 4, 30, 0, 2], ...both([152, 34, 0, 4]), spine: [-14, 0, 0], head: [-10, 0, 0] },
      ],
    }),
  },
  {
    id: 'saut-de-chat',
    name: 'Saut de chat',
    type: 'leap',
    difficulty: 6,
    beats: 4,
    description: 'The front leg unfolds in the air into a wide split.',
    animation: leap({
      hop: { from: 1.8, to: 3, height: 0.46 },
      go: 2.4,
      landOn: 'right',
      kick: [72, 10, 25, 118, 2],
      push: { armL: [120, 20, 60, 40], armR: ARMS.second },
      landing: { armL: [120, 30, 60, 40], armR: ARMS.second },
      air: [
        { at: 2.08, go: 1.0, over: IN_AIR, legR: [96, 8, 20, 96, 2], legL: [-52, 4, 30, 0, 2], armL: ARMS.fifth, armR: ARMS.second, spine: [-4, 0, 0] },
        { at: 2.48, go: 1.6, over: IN_AIR, legR: [90, 4, 20, 0, 2], legL: [-84, 4, 30, 0, 2], armL: ARMS.fifth, armR: ARMS.second, spine: [-8, 0, 0], head: [-6, 0, 0] },
        { at: 2.7, go: 1.9, over: IN_AIR, legR: [70, 4, 20, 0, 2], legL: [-80, 4, 30, 0, 2], armL: ARMS.fifth, armR: ARMS.second, spine: [-6, 0, 0], head: [-6, 0, 0] },
      ],
    }),
  },
  {
    id: 'grand-jete',
    name: 'Grand jeté',
    type: 'leap',
    difficulty: 7,
    beats: 4,
    description: 'The big one: straight legs brushed into a full split.',
    animation: leap({
      hop: { from: 1.7, to: 3, height: 0.54 },
      go: 2.8,
      landOn: 'right',
      kick: [56, 4, 25, 0, 2],
      push: { armL: [70, 10, 0, 6], armR: ARMS.second },
      landing: ARABESQUE_ARMS,
      air: [
        { at: 2.1, go: 1.3, over: IN_AIR, legR: splitFront, legL: [-74, 4, 35, 0, 2], ...ARABESQUE_ARMS, spine: [-6, 0, 0], head: [-6, 0, 0] },
        { at: 2.4, go: 1.75, over: IN_AIR, legR: [92, 4, 25, 0, 2], legL: [-90, 4, 35, 0, 2], ...ARABESQUE_ARMS, spine: [-10, 0, 0], head: [-8, 0, 0] },
        { at: 2.65, go: 2.12, over: IN_AIR, legR: [74, 4, 25, 0, 2], legL: splitBack, ...ARABESQUE_ARMS, spine: [-8, 0, 0], head: [-6, 0, 0] },
      ],
    }),
  },
  {
    id: 'tour-jete',
    name: 'Tour jeté',
    type: 'leap',
    difficulty: 8,
    beats: 4,
    description: 'Kicks forward, flips to face the other way, lands in arabesque.',
    animation: leap({
      hop: { from: 1.8, to: 3, height: 0.5 },
      go: 2.1,
      landOn: 'right',
      kick: [74, 2, 20, 0, 2],
      push: { ...both([130, 20, 40, 20]) },
      trail: [-70, 4, 40, 0, 2],
      landing: { turn: 180, ...ARABESQUE_ARMS, head: [-8, 0, 0] },
      endTurn: 360,
      air: [
        { at: 2.05, go: 0.95, turn: 35, over: IN_AIR, legR: [92, 2, 20, 0, 2], legL: [6, 2, 20, 0, 2], ...both(ARMS.fifth) },
        { at: 2.4, go: 1.35, turn: 130, over: IN_AIR, legR: [34, 2, 25, 0, 2], legL: [-30, 2, 25, 0, 2], ...both(ARMS.fifth) },
        { at: 2.7, go: 1.7, turn: 178, over: IN_AIR, legR: [10, 2, 30, 0, 2], legL: [-84, 4, 40, 0, 2], ...both([125, 40, 30, 20]), spine: [6, 0, 0], head: [-8, 0, 0] },
      ],
    }),
  },
  {
    id: 'switch-leap',
    name: 'Switch leap',
    type: 'leap',
    difficulty: 9,
    beats: 4,
    description: 'One leg kicks forward, then the legs swap into a split.',
    animation: leap({
      hop: { from: 1.55, to: 3, height: 0.62 },
      go: 2.7,
      landOn: 'left',
      kick: [72, 4, 15, 0, 2],
      push: both([20, 78, 0, 6]),
      landing: both([20, 92, 0, 6]),
      air: [
        { at: 1.75, go: 0.95, over: IN_AIR, legR: [84, 4, 15, 0, 2], legL: [-32, 4, 20, 0, 2], ...both([16, 92, 0, 4]) },
        { at: 2.1, go: 1.4, over: IN_AIR, legR: [0, 4, 20, 8, 2], legL: [4, 4, 20, 8, 2], ...both([16, 100, 0, 4]) },
        { at: 2.45, go: 1.9, over: IN_AIR, legR: [-90, 4, 30, 0, 2], legL: [91, 4, 20, 0, 2], ...both([16, 96, 0, 4]), spine: [-8, 0, 0], head: [-6, 0, 0] },
        { at: 2.7, go: 2.2, over: IN_AIR, legR: [-84, 4, 30, 0, 2], legL: [72, 4, 20, 0, 2], ...both([16, 94, 0, 4]), spine: [-6, 0, 0] },
      ],
    }),
  },
  {
    id: 'calypso',
    name: 'Calypso',
    type: 'leap',
    difficulty: 10,
    beats: 4,
    description: 'A full turning leap, back arched, back leg curled.',
    animation: leap({
      flaw: { droop: 0.8 },
      hop: { from: 1.6, to: 3, height: 0.58 },
      go: 2.3,
      landOn: 'right',
      kick: [58, 24, 30, 0, 2],
      push: { armL: [100, 30, 40, 20], armR: ARMS.second, spine: [0, 0, 10] },
      trail: [-58, 24, 50, 60, 2],
      landing: { turn: 360, armL: ARMS.second, armR: [130, 40, 40, 20], spine: [-6, 0, 0] },
      air: [
        { at: 1.95, go: 0.95, turn: 80, over: IN_AIR, legR: [78, 34, 30, 0, 2], legL: [-44, 14, 45, 60, 2], ...both([140, 40, 30, 15]), spine: [-14, 0, 10], head: [-14, 0, 0] },
        { at: 2.35, go: 1.45, turn: 215, over: IN_AIR, legR: [80, 36, 30, 0, 2], legL: [-74, 18, 50, 88, 2], armL: ARMS.fifth, armR: [140, 40, 10, 10], spine: [-30, 0, 8], head: [-24, 0, 0] },
        { at: 2.7, go: 1.85, turn: 325, over: IN_AIR, legR: [48, 18, 30, 0, 2], legL: [-74, 20, 50, 84, 2], armL: [100, 60, 20, 20], armR: [140, 40, 10, 10], spine: [-22, 0, 4], head: [-16, 0, 0] },
      ],
    }),
  },
];
