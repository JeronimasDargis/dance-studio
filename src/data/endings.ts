import { makeClip, type Clip } from '../dance/clip';
import { footwork, type Body, type Foot, type Footwork, type Hips } from '../dance/footwork';
import { both } from '../dance/poses';

export interface EndingDefinition {
  id: string;
  name: string;
  /** One plain sentence for the choreography menu. */
  description: string;
  animation: ReturnType<typeof footwork>;
}

/** Beats from the end of the last move until the pose is hit, on the band's final chord. */
export const ENDING_HIT = 4;
/** Beats the pose is held. */
export const ENDING_HOLD = 4;

/** A gathering of breath over three beats, a coil on the last one, then the pose snaps in on the chord. */
function finish(pose: { left: Foot[]; right: Foot[]; hips: Omit<Hips, 'at'>; body: Omit<Body, 'at'>; coil?: Omit<Hips, 'at'> }): Footwork {
  const { hips, body } = pose;
  const hit = ENDING_HIT;
  return {
    beats: hit + ENDING_HOLD,
    accent: hit,
    hold: true,
    left: pose.left,
    right: pose.right,
    hips: [{ at: 1, drop: 0.05 }, { at: 2, drop: 0.02 }, { at: 3, drop: 0.13, ...pose.coil }, { at: 3.5, drop: 0.13, ...pose.coil }, { at: hit, take: 0.5, x: 0, z: 0, face: 0, ...hips }],
    body: [
      { at: 1, spine: [6, 0, 0], ...both([24, 40, 20, 30]) },
      { at: 2, spine: [-3, 0, 0], head: [-4, 0, 0], ...both([30, 62, 0, 20]) },
      { at: 3, spine: [22, 0, 0], head: [16, 0, 0], ...both([52, 6, 62, 92]) },
      { at: 3.5, spine: [24, 0, 0], head: [18, 0, 0], ...both([52, 6, 62, 94]) },
      { at: hit, take: 0.5, ...body },
    ],
  };
}

export const ENDINGS: readonly EndingDefinition[] = [
  {
    id: 'jazz-hands',
    name: 'Jazz hands',
    description: 'A wide lunge with both arms flung up and out.',
    animation: footwork(
      finish({
        coil: { x: 0.14 },
        left: [{ at: 3, x: 0.34, out: 60 }],
        right: [{ at: 4, x: -0.78, out: 40, take: 0.5 }],
        hips: { x: -0.02, drop: 0.3 },
        body: { spine: [-4, 4, 0], head: [-10, 0, 0], ...both([22, 136, 0, 4]) },
      }),
    ),
  },
  {
    id: 'hat-tip',
    name: 'Hat tip',
    description: 'Hip out, one knee popped, tipping a hat that is not there.',
    animation: footwork(
      finish({
        left: [{ at: 3, x: 0.07, out: 35 }],
        right: [{ at: 4, x: -0.1, z: 0.2, ball: 1, out: 0 }],
        hips: { x: 0.18, z: -0.02, drop: 0.05 },
        body: { spine: [4, -20, -8], head: [14, -8, -12], armL: [-1, 38, 85, 82], armR: [36, 84, -34, 136] },
      }),
    ),
  },
  {
    id: 'low-kneel',
    name: 'Low kneel',
    description: 'Down on one knee with an arm punched at the ceiling.',
    animation: footwork(
      finish({
        coil: { z: 0.14, drop: 0.2 },
        left: [{ at: 3, x: 0.2, z: 0.36, out: 20 }],
        right: [{ at: 4, x: -0.1, z: -0.39, ball: 2, up: -0.12, out: 5, take: 0.5 }],
        hips: { drop: 0.415 },
        body: { spine: [-4, 0, 0], head: [-16, 0, 0], armL: [16, 68, 0, 4], armR: [176, 6, 0, 0] },
      }),
    ),
  },
  {
    id: 'layback',
    name: 'Layback',
    description: 'Side on, leaning right back over a bent knee, one leg long in front.',
    animation: footwork(
      finish({
        coil: { face: 30 },
        left: [{ at: 4, x: 0.62, z: 0.06, out: 5 }],
        right: [{ at: 3, x: -0.12, z: -0.02, out: 30 }],
        hips: { x: -0.06, face: 72, drop: 0.24 },
        body: { spine: [-46, 0, 0], head: [-24, 0, 0], armL: [70, 6, 0, 4], armR: [186, 14, 0, 6] },
      }),
    ),
  },
  {
    id: 'high-knee',
    name: 'High knee',
    description: 'Tall on one leg, knee pulled up, one arm high and one straight out.',
    animation: footwork(
      finish({
        left: [],
        right: [{ at: 4, x: 0.02, z: 0.2, up: 0.44, ball: 2, out: -14 }],
        hips: { x: 0.05, z: 0.02, drop: 0 },
        body: { spine: [-6, 4, 0], head: [-6, -24, 0], armL: [174, 8, 0, 2], armR: [6, 92, 0, 2] },
      }),
    ),
  },
];

const byId = new Map(ENDINGS.map((e) => [e.id, e]));
export const ENDING_IDS: ReadonlySet<string> = new Set(byId.keys());

export function getEnding(id: string): EndingDefinition {
  const ending = byId.get(id);
  if (!ending) throw new Error(`Unknown ending: ${id}`);
  return ending;
}

const clips = new Map<string, Clip>();
export function getEndingClip(id: string): Clip {
  let clip = clips.get(id);
  if (!clip) {
    clip = makeClip(ENDING_HIT + ENDING_HOLD, getEnding(id).animation);
    clips.set(id, clip);
  }
  return clip;
}
