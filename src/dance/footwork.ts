import { BODY } from './body';
import type { Key, MoveAnimation } from './clip';
import { plant } from './plant';
import { smooth, type Leg, type Pose } from './pose';
import { NEUTRAL, STRAIGHT } from './poses';

/**
 * Grounded dancing, written as where each foot lands and when. The legs are worked out from that,
 * so a planted foot stays put while the hips move over it.
 *
 * Positions are in metres on the stage, measured from where the dancer starts: `x` towards the
 * dancer's left as they face the audience, `z` towards the audience.
 */
interface Cue {
  /** Beat of arrival. */
  at: number;
  /** Beats taken to get there. By default, all the time since the cue before. */
  take?: number;
}
export interface Foot extends Cue {
  x?: number;
  z?: number;
  /** Degrees the toes point outwards. */
  out?: number;
  /** 0 flat, 1 on the ball of the foot, 2 pointed (for a foot off the floor). */
  ball?: number;
  /** Height off the floor on arrival, for kicks and taps in the air. */
  up?: number;
  /** Height the foot passes through on the way. */
  lift?: number;
}
export interface Hips extends Cue {
  x?: number;
  z?: number;
  /** How far the knees bend, as metres lower than standing. */
  drop?: number;
  /** Which way the body faces: 0 is the audience, positive is towards the dancer's left. */
  face?: number;
}
type Upper = Pick<Pose, 'spine' | 'head' | 'armL' | 'armR'>;
export interface Body extends Cue, Partial<Upper> {}

export interface Footwork {
  beats: number;
  left: readonly Foot[];
  right: readonly Foot[];
  hips: readonly Hips[];
  body: readonly Body[];
  /** Metres travelled to the dancer's left by the end. */
  travel?: number;
  /** How much the knees give on every beat. */
  bounce?: number;
  /** Stay in the last position instead of closing the feet. */
  hold?: boolean;
  accent?: number;
  crux?: number;
}

/** Frames per beat. Divides by three, so swung off-beats fall exactly on a frame. */
const FRAMES = 12;
const FOOT_TAKES = 0.42;
const FOOT_LIFT = 0.055;
const STANCE = -0.045;
const HOME = BODY.hipWidth + STANCE;
const HIPS_UP = STRAIGHT + BODY.ankle;
const LEG = BODY.thigh + BODY.shin - 0.002;
const RISE = (50 * Math.PI) / 180;

/** Height of the ankle above the floor with the foot flat, or up on the ball. */
const ankleHeight = (ball: number) => {
  const pitch = RISE * Math.min(1, ball);
  return BODY.ankle * Math.cos(pitch) + BODY.toe * Math.sin(pitch);
};

const FOOT_HOME = { x: HOME, z: 0, out: 45, ball: 0, up: 0, lift: 0 };
const HIPS_HOME = { x: 0, z: 0, drop: 0, face: 0 };
const BODY_HOME: Upper = { spine: NEUTRAL.spine, head: NEUTRAL.head, armL: NEUTRAL.armL, armR: NEUTRAL.armR };

/** Fills in whatever each cue leaves out from the one before. */
function fill<T extends object>(home: T, cues: readonly (Cue & Partial<T>)[]): (Cue & T)[] {
  const out: (Cue & T)[] = [{ ...home, at: 0 }];
  for (const cue of cues) out.push({ ...out[out.length - 1], take: undefined, ...cue });
  return out;
}
/** The cues either side of a beat, and how far between them the dancer is. */
function between<T extends Cue>(cues: readonly T[], beat: number): [T, T, number] {
  const next = cues.findIndex((c) => c.at > beat);
  if (next < 0) return [cues[cues.length - 1], cues[cues.length - 1], 1];
  const [a, b] = [cues[next - 1], cues[next]];
  const from = Math.max(a.at, b.at - (b.take ?? Infinity));
  return [a, b, Math.max(0, (beat - from) / (b.at - from))];
}
const mix = (a: number, b: number, u: number) => a + (b - a) * u;

export function footwork(options: Footwork): MoveAnimation {
  const { beats, travel = 0, bounce = 0.018, hold } = options;
  // Close the feet on the last beat, ready for whatever comes next.
  const last = beats - 1 / FRAMES;
  const feet = ([1, -1] as const).map((side) => {
    const home = { ...FOOT_HOME, x: side * HOME };
    const cues = [...(side === 1 ? options.left : options.right)];
    if (!hold) cues.push({ at: beats, x: side * HOME + travel, z: 0, out: 45, ball: 0, up: 0, lift: undefined });
    const full = fill<typeof home>(home, cues.map((c) => ({ take: FOOT_TAKES, up: 0, ball: 0, ...c })));
    // Lift a foot that steps somewhere new; leave one that stays.
    full.forEach((c, i) => {
      const before = full[i - 1];
      if (!before) return;
      const moved = Math.hypot(c.x - before.x, c.z - before.z) > 0.01;
      c.lift = cues[i - 1].lift ?? (moved && !c.up && !before.up ? FOOT_LIFT : 0);
    });
    return { side, cues: full };
  });
  const hips = fill(HIPS_HOME, [...options.hips, ...(hold ? [] : [{ at: last, x: travel, z: 0, drop: 0, face: 0 }])]);
  const body = fill(BODY_HOME, [...options.body, ...(hold ? [] : [{ at: beats, ...BODY_HOME }])]);

  const frame = (beat: number): Key => {
    const [h0, h1, hu] = between(hips, beat);
    const e = smooth(hu);
    const x = mix(h0.x, h1.x, e);
    const z = mix(h0.z, h1.z, e);
    const face = mix(h0.face, h1.face, e);
    const settled = hold ? 1 - smooth(beat - (options.accent ?? 0) + 1) : smooth((beats - beat) / 0.6);
    const give = bounce * (0.5 + 0.5 * Math.cos(beat * 2 * Math.PI)) * smooth(beat / 0.6) * settled;
    let height = HIPS_UP - mix(h0.drop, h1.drop, e) - give;
    const [c, s] = [Math.cos((face * Math.PI) / 180), Math.sin((face * Math.PI) / 180)];
    const placed = feet.map(({ side, cues }) => {
      const [a, b, u] = between(cues, beat);
      const f = smooth(u);
      const ball = mix(a.ball, b.ball, f);
      const [dx, dz] = [mix(a.x, b.x, f) - x, mix(a.z, b.z, f) - z];
      const up = mix(a.up, b.up, f) + 4 * b.lift * u * (1 - u);
      const out = side * (dx * c - dz * s) - BODY.hipWidth;
      const ahead = dx * s + dz * c;
      const ankle = ankleHeight(ball) + up;
      // Sink rather than let a foot on the floor drag because the leg cannot reach.
      if (up < 0.005) height = Math.min(height, ankle + Math.sqrt(Math.max(0, LEG * LEG - out * out - ahead * ahead)));
      return { ankle, ahead, out, turnout: mix(a.out, b.out, f), ball };
    });
    const legs = placed.map((p): Leg => plant(height - p.ankle, p.ahead, p.out, p.turnout, p.ball));
    const [b0, b1, bu] = between(body, beat);
    const upper = (part: keyof Upper) => b0[part].map((v, i) => mix(v, b1[part][i], smooth(bu)));
    return {
      at: beat,
      go: x,
      forward: z,
      turn: face,
      over: [0, 0],
      legL: legs[0],
      legR: legs[1],
      spine: upper('spine') as Pose['spine'],
      head: upper('head') as Pose['head'],
      armL: upper('armL') as Pose['armL'],
      armR: upper('armR') as Pose['armR'],
    };
  };
  const count = Math.round((hold ? (options.accent ?? beats) + 0.5 : beats) * FRAMES) - 1;
  return {
    keys: Array.from({ length: count }, (_, i) => frame((i + 1) / FRAMES)),
    accent: options.accent ?? beats - 1,
    crux: options.crux,
    hold,
  };
}
