import type { FlawSettings } from './flaws';
import { AT, flatten, mirror, POSE_SIZE, smooth, type FlatPose, type Pose } from './pose';
import { NEUTRAL } from './poses';
import { floorHeight } from './skeleton';

/**
 * One moment in a move. Anything left out of the pose is taken from the neutral pose;
 * `turn`, `go` and `forward` carry on from the keyframe before.
 */
export interface Key extends Partial<Pose> {
  /** Beat within the move. */
  at: number;
  /** Total rotation so far in degrees. Positive turns to the dancer's left. */
  turn?: number;
  /** Distance travelled so far in metres, along the direction of travel. */
  go?: number;
  /** Distance stepped towards the audience so far in metres, whichever way the dancer faces. */
  forward?: number;
}

/** The body leaves the floor between two beats and rises by `height` metres. */
export interface Hop {
  from: number;
  to: number;
  height: number;
}

export interface MoveAnimation {
  /** The first and last keys (neutral pose) are added for you. With `hold`, only the first. */
  keys: readonly Key[];
  hops?: readonly Hop[];
  /**
   * Which way the dancer faces during the move: 0 is the audience, 90 is side on.
   * Travelling moves go towards the dancer's left when facing 0, and forwards when facing 90.
   */
  facing?: number;
  /** Keep the eyes on the audience and whip the head round, as dancers do in turns. */
  spot?: boolean;
  /** Beat at which mistakes show and points are given. By default, the last landing. */
  crux?: number;
  /** The beat the move is danced for. By default, the last landing or the end of the turn. */
  accent?: number;
  /** Stay in the last pose instead of returning to neutral. For endings. */
  hold?: boolean;
  /** Corrections to how the move goes wrong when a dancer makes a mistake. Most moves need none. */
  flaw?: FlawSettings;
}

export interface Clip {
  beats: number;
  crux: number;
  /** The moment that belongs on the beat: the last landing, or a turn coming to rest. Always a whole beat. */
  accent: number;
  /** When the move proper begins, after the first steps of preparation. */
  onset: number;
  /** Total distance travelled in metres. */
  travel: number;
  /** Total rotation in degrees, a multiple of 360. */
  rotation: number;
  hops: readonly Hop[];
  flaw?: FlawSettings;
  sample(beat: number, mirrored: boolean, out: Sample): Sample;
}

/** Everything needed to place a dancer at one instant. */
export interface Sample {
  pose: FlatPose;
  /** Facing in degrees, including the move's own rotation. */
  yaw: number;
  /** Distance travelled across the stage so far. */
  go: number;
  /** Distance stepped towards the audience. */
  forward: number;
  /** Height of the body when airborne, and how much to use it instead of standing on the floor. */
  airHeight: number;
  airborne: boolean;
}

export const newSample = (): Sample => ({ pose: new Float64Array(POSE_SIZE), yaw: 0, go: 0, forward: 0, airHeight: 0, airborne: false });

const CHANNELS = POSE_SIZE + 3;
const TURN = POSE_SIZE;
const GO = POSE_SIZE + 1;
const FORWARD = POSE_SIZE + 2;
/** Beats taken to turn from facing front to the move's facing, and back. */
const FACE_IN = 0.9;
const FACE_OUT = 1;

/** Turns keyframes into a smooth clip that can be sampled at any beat. */
export function makeClip(beats: number, animation: MoveAnimation): Clip {
  const times: number[] = [];
  const values: Float64Array[] = [];
  let turn = 0;
  let go = 0;
  let forward = 0;
  const push = (key: Key) => {
    turn = key.turn ?? turn;
    go = key.go ?? go;
    forward = key.forward ?? forward;
    const { at, turn: _t, go: _g, forward: _f, ...pose } = key;
    const row = new Float64Array(CHANNELS);
    row.set(flatten({ ...NEUTRAL, ...pose }));
    row[TURN] = turn;
    row[GO] = go;
    row[FORWARD] = forward;
    times.push(at);
    values.push(row);
  };
  push({ at: 0 });
  animation.keys.forEach(push);
  push(animation.hold ? { ...animation.keys.at(-1)!, at: beats } : { at: beats });
  const slopes = monotoneSlopes(times, values);
  const hops = animation.hops ?? [];
  const facing = animation.facing ?? 0;

  const channels = (beat: number, out: Float64Array) => {
    const t = Math.min(beats, Math.max(0, beat));
    let i = 0;
    while (i < times.length - 2 && t > times[i + 1]) i++;
    const h = times[i + 1] - times[i];
    const u = (t - times[i]) / h;
    const u2 = u * u;
    const u3 = u2 * u;
    const [a, b, c, d] = [2 * u3 - 3 * u2 + 1, (u3 - 2 * u2 + u) * h, 3 * u2 - 2 * u3, (u3 - u2) * h];
    for (let k = 0; k < CHANNELS; k++) {
      out[k] = a * values[i][k] + b * slopes[i][k] + c * values[i + 1][k] + d * slopes[i + 1][k];
    }
  };

  // Hips follow a smooth arc in the air however the legs move, so measure the height at each end.
  const row = new Float64Array(CHANNELS);
  const standing = (beat: number) => {
    channels(beat, row);
    return floorHeight(row.slice(0, POSE_SIZE));
  };
  const arcs = hops.map((hop) => ({ ...hop, start: standing(hop.from), end: standing(hop.to) }));

  return {
    beats,
    crux: animation.crux ?? hops.at(-1)?.to ?? beats * 0.6,
    accent: animation.accent ?? hops.at(-1)?.to ?? animation.keys.find((k) => k.turn === turn)?.at ?? beats * 0.75,
    onset: Math.min(1, hops[0]?.from ?? 1),
    travel: go,
    rotation: turn,
    hops,
    flaw: animation.flaw,
    sample(beat, mirrored, out) {
      channels(beat, row);
      out.pose.set(row.subarray(0, POSE_SIZE));
      const faceAmount = Math.min(smooth(beat / FACE_IN), smooth((beats - beat) / FACE_OUT));
      const yaw = row[TURN] + facing * faceAmount;
      if (animation.spot) out.pose[AT.head + 1] += spotting(row[TURN]);
      if (mirrored) mirror(out.pose);
      out.yaw = mirrored ? -yaw : yaw;
      out.go = mirrored ? -row[GO] : row[GO];
      out.forward = row[FORWARD];
      const arc = arcs.find((a) => beat > a.from && beat < a.to);
      out.airborne = arc !== undefined;
      if (arc) {
        const u = (beat - arc.from) / (arc.to - arc.from);
        out.airHeight = arc.start + (arc.end - arc.start) * u + 4 * arc.height * u * (1 - u);
      }
      return out;
    },
  };
}

/** Head angle relative to the body that holds the gaze to the front for as long as it can. */
export function spotting(turn: number): number {
  const limit = 70;
  const sign = Math.sign(turn) || 1;
  const phase = Math.abs(turn) % 360;
  if (phase <= limit) return -sign * phase;
  if (phase >= 360 - limit) return sign * (360 - phase);
  const u = (phase - limit) / (360 - 2 * limit);
  return sign * (-limit + 2 * limit * smooth(u));
}

/** Fritsch-Carlson slopes: smooth through every key, and never overshoots one. */
function monotoneSlopes(times: number[], values: Float64Array[]): Float64Array[] {
  const n = times.length;
  const slopes = values.map(() => new Float64Array(CHANNELS));
  for (let k = 0; k < CHANNELS; k++) {
    for (let i = 1; i < n - 1; i++) {
      const h0 = times[i] - times[i - 1];
      const h1 = times[i + 1] - times[i];
      const d0 = (values[i][k] - values[i - 1][k]) / h0;
      const d1 = (values[i + 1][k] - values[i][k]) / h1;
      if (d0 * d1 <= 0) continue;
      const w0 = 2 * h1 + h0;
      const w1 = h1 + 2 * h0;
      slopes[i][k] = (w0 + w1) / (w0 / d0 + w1 / d1);
    }
  }
  return slopes;
}
