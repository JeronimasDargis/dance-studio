import type { Key } from '../../dance/clip';
import { plant } from '../../dance/plant';
import type { Leg } from '../../dance/pose';
import { ARMS, both, LEGS, legs, ON_LEFT, PLIE, STRAIGHT, tilt } from '../../dance/poses';
import type { MoveDefinition } from './types';

/** Fourth position, knees bent, ready to push off and turn on the left leg. */
const fourth: Partial<Key> = {
  legL: plant(PLIE + 0.03, 0.17, -0.05, 40),
  legR: plant(PLIE + 0.03, -0.17, -0.05, 40),
  armL: ARMS.second,
  armR: ARMS.first,
};
/** Down from the turn into a soft fourth. */
const settle: Partial<Key> = {
  legL: plant(PLIE + 0.06, 0.12, -0.05, 40),
  legR: plant(PLIE + 0.06, -0.12, -0.05, 40),
  ...both([25, 55, 10, 20]),
};
const crossed = legs(LEGS.rise);
crossed.legL = plant(STRAIGHT, 0.075, -0.085, 40, 1);
crossed.legR = plant(STRAIGHT, -0.075, -0.085, 40, 1);

const paddle = (at: number, turn: number, tapping: boolean): Key => ({
  at,
  turn,
  over: ON_LEFT,
  legL: plant(PLIE + 0.05, 0, -0.08, 25),
  legR: tapping ? plant(PLIE + 0.05, 0.05, 0.3, 20, 1) : [24, 32, 20, 42, 2],
  spine: tapping ? [4, -10, 0] : [0, 8, 0],
  armL: [20, 100, 0, 12],
  armR: [30, tapping ? 55 : 72, 0, 12],
});

const chaine = (at: number, turn: number, go: number, open: boolean): Key => ({
  at,
  turn,
  go,
  ...legs(plant(STRAIGHT - 0.004, 0, open ? 0.03 : -0.05, 35, 1)),
  ...both(open ? [58, 34, 60, 55] : ARMS.first),
});

const pique = (at: number, turn: number, go: number): Key => ({
  at,
  turn,
  go,
  over: ON_LEFT,
  legL: LEGS.support,
  legR: [-8, 40, 70, 88, 2],
  ...both(ARMS.first),
});
const reach = (at: number, turn: number, go: number): Key => ({
  at,
  turn,
  go,
  over: [0, 1],
  legR: LEGS.bent,
  legL: [22, 34, 40, 0, 2],
  armL: ARMS.second,
  armR: ARMS.first,
});

const whipFront: Leg = [82, 8, 40, 0, 2];
const whipSide: Leg = [22, 80, 60, 0, 2];
/** One fouetté, facing front as the leg extends, then whipping round in passé. */
const fouette = (start: number, turnsDone: number): Key[] => [
  { at: start, turn: turnsDone * -360, over: ON_LEFT, legL: LEGS.bent, legR: whipFront, ...both(ARMS.first) },
  { at: start + 0.36, turn: turnsDone * -360 - 40, over: ON_LEFT, legL: LEGS.support, legR: whipSide, ...both(ARMS.second) },
  { at: start + 0.68, turn: turnsDone * -360 - 190, over: ON_LEFT, legL: LEGS.support, legR: LEGS.passe, ...both(ARMS.first) },
];

export const TURNS: readonly MoveDefinition[] = [
  {
    id: 'soutenu',
    name: 'Soutenu',
    type: 'turn',
    difficulty: 1,
    beats: 4,
    description: 'Feet crossed tightly, arms overhead, one smooth turn.',
    animation: {
      spot: true,
      crux: 2.6,
      keys: [
        { at: 0.8, legL: plant(PLIE + 0.04, 0, 0, 45), legR: plant(PLIE + 0.04, 0, 0.26, 45, 0.7), ...both(ARMS.second), spine: [0, 6, 0] },
        { at: 1.4, turn: 40, ...crossed, ...both([110, 30, 70, 45]) },
        { at: 1.95, turn: 150, ...crossed, ...both(ARMS.fifth) },
        { at: 3, turn: 360, ...crossed, ...both(ARMS.fifth) },
        { at: 3.5, ...both(ARMS.second), legL: LEGS.plie, legR: LEGS.plie },
      ],
    },
  },
  {
    id: 'paddle-turn',
    name: 'Paddle turn',
    type: 'turn',
    difficulty: 2,
    beats: 4,
    description: 'One foot taps the dancer round in four pushes.',
    animation: {
      crux: 2.5,
      keys: [
        paddle(1, 0, true),
        paddle(1.25, 50, false),
        paddle(1.5, 90, true),
        paddle(1.75, 140, false),
        paddle(2, 180, true),
        paddle(2.25, 230, false),
        paddle(2.5, 270, true),
        paddle(2.75, 320, false),
        paddle(3, 360, true),
      ],
    },
  },
  {
    id: 'chaines',
    name: 'Chaîné turns',
    type: 'turn',
    difficulty: 3,
    beats: 4,
    description: 'A chain of quick turns travelling along a line.',
    animation: {
      spot: true,
      crux: 2.5,
      keys: [
        { at: 0.5, legR: plant(PLIE + 0.04, 0, -0.02, 45), legL: plant(PLIE + 0.04, 0, 0.24, 45, 0.7), armL: ARMS.second, armR: ARMS.first },
        chaine(0.85, 60, 0.2, true),
        chaine(1.15, 240, 0.6, false),
        chaine(1.45, 420, 1.0, true),
        chaine(1.75, 600, 1.4, false),
        chaine(2.05, 780, 1.8, true),
        chaine(2.35, 960, 2.15, false),
        chaine(2.65, 1070, 2.35, true),
        { at: 3, turn: 1080, go: 2.4, ...legs(LEGS.plie), ...both(ARMS.second) },
      ],
    },
  },
  {
    id: 'pique-turn',
    name: 'Piqué turns',
    type: 'turn',
    difficulty: 4,
    beats: 4,
    description: 'Steps straight up onto one leg and spins, twice.',
    animation: {
      spot: true,
      crux: 2.5,
      keys: [
        reach(0.5, 0, 0),
        pique(0.85, 50, 0.55),
        pique(1.4, 290, 0.6),
        reach(1.75, 360, 0.75),
        pique(2.1, 410, 1.35),
        pique(2.65, 660, 1.4),
        { at: 3, turn: 720, go: 1.5, ...legs(LEGS.plie), ...both(ARMS.second) },
      ],
    },
  },
  {
    id: 'pirouette',
    name: 'Pirouette',
    type: 'turn',
    difficulty: 5,
    beats: 4,
    description: 'A double turn on one leg, toe drawn up to the knee.',
    animation: {
      spot: true,
      crux: 2.5,
      keys: [
        { at: 0.75, ...fourth },
        { at: 1.12, turn: -60, over: ON_LEFT, legL: LEGS.support, legR: LEGS.passe, ...both(ARMS.first) },
        { at: 2.6, turn: -680, over: ON_LEFT, legL: LEGS.support, legR: LEGS.passe, ...both(ARMS.first) },
        { at: 3, turn: -720, ...settle },
      ],
    },
  },
  {
    id: 'attitude-turn',
    name: 'Attitude turn',
    type: 'turn',
    difficulty: 6,
    beats: 4,
    description: 'Back leg lifted and curved behind, one arm high.',
    animation: {
      flaw: { falls: 'ahead' },
      crux: 2.5,
      keys: [
        { at: 0.75, ...fourth },
        { at: 1.25, turn: 40, over: ON_LEFT, legL: LEGS.support, legR: [-68, 34, 62, 78, 2], armL: ARMS.second, armR: ARMS.fifth, spine: [-4, 0, 0], head: [-6, -14, 0] },
        { at: 2.55, turn: 325, over: ON_LEFT, legL: LEGS.support, legR: [-70, 34, 62, 78, 2], armL: ARMS.second, armR: ARMS.fifth, spine: [-4, 0, 0], head: [-6, -14, 0] },
        { at: 3, turn: 360, ...settle },
      ],
    },
  },
  {
    id: 'arabesque-turn',
    name: 'Arabesque turn',
    type: 'turn',
    difficulty: 7,
    beats: 4,
    description: 'Turns in one long line, leg straight out behind.',
    animation: {
      flaw: { falls: 'ahead' },
      crux: 2.4,
      keys: [
        { at: 0.7, ...fourth },
        { at: 1.25, turn: 45, over: ON_LEFT, ...tilt(24, LEGS.support, [-90, 4, 45, 0, 2]), armL: [112, 4, 0, 2], armR: [20, 88, 0, 4], spine: [-16, 0, 0], head: [-10, 0, 0] },
        { at: 2.5, turn: 320, over: ON_LEFT, ...tilt(26, LEGS.support, [-93, 4, 45, 0, 2]), armL: [112, 4, 0, 2], armR: [20, 88, 0, 4], spine: [-16, 0, 0], head: [-10, 0, 0] },
        { at: 3, turn: 360, ...settle },
      ],
    },
  },
  {
    id: 'a-la-seconde',
    name: 'À la seconde turn',
    type: 'turn',
    difficulty: 8,
    beats: 4,
    description: 'Spins with one leg held straight out to the side.',
    animation: {
      spot: true,
      crux: 2.5,
      keys: [
        { at: 0.7, ...fourth },
        { at: 1.1, turn: -50, over: ON_LEFT, legL: LEGS.support, legR: [16, 84, 65, 0, 2], ...both(ARMS.second), spine: [0, 5, 0] },
        { at: 2.58, turn: -675, over: ON_LEFT, legL: LEGS.support, legR: [16, 86, 65, 0, 2], ...both(ARMS.second), spine: [0, 5, 0] },
        { at: 3, turn: -720, ...settle },
      ],
    },
  },
  {
    id: 'illusion',
    name: 'Illusion turn',
    type: 'turn',
    difficulty: 9,
    beats: 4,
    description: 'The body dives down as the back leg circles overhead.',
    animation: {
      // Go wrong on the way down, before the leg is straight up.
      flaw: { start: 1.15, falls: 'ahead' },
      crux: 2.5,
      keys: [
        { at: 0.75, over: ON_LEFT, legL: LEGS.bent, legR: [48, 8, 30, 0, 2], ...both([120, 30, 0, 10]) },
        { at: 1.25, turn: 40, over: ON_LEFT, ...tilt(35, LEGS.bent, [-60, 4, 30, 0, 2]), spine: [25, 0, 0], ...both([100, 12, 0, 6]) },
        { at: 1.85, turn: 180, over: ON_LEFT, ...tilt(82, plant(0.8, 0, -0.07, 25), [-168, 2, 20, 0, 2]), spine: [62, 0, 0], ...both([140, 10, 0, 6]), head: [20, 0, 0] },
        { at: 2.45, turn: 320, over: ON_LEFT, ...tilt(35, LEGS.bent, [-60, 4, 30, 0, 2]), spine: [25, 0, 0], ...both([80, 30, 0, 6]) },
        { at: 3.0, turn: 360, ...settle },
      ],
    },
  },
  {
    id: 'fouettes',
    name: 'Fouetté turns',
    type: 'turn',
    difficulty: 10,
    beats: 8,
    description: 'The leg whips front to side to knee, turn after turn.',
    animation: {
      spot: true,
      crux: 5.6,
      keys: [
        { at: 0.6, ...fourth },
        ...[0, 1, 2, 3, 4].flatMap((i) => fouette(1 + i, i)),
        { at: 6, turn: -1800, over: ON_LEFT, legL: LEGS.support, legR: LEGS.passe, ...both(ARMS.first) },
        { at: 6.6, turn: -1800, ...settle },
      ],
    },
  },
];
