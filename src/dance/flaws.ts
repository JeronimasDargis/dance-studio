import type { Rng } from '../core/rng';
import type { Outcome } from '../core/types';
import { newSample, type Clip, type Sample } from './clip';
import { AT, blend, POSE_SIZE, smooth, type FlatPose } from './pose';
import { floorHeight } from './skeleton';

/** Optional corrections for a move whose shape does not break convincingly with the usual settings. */
export interface FlawSettings {
  /** Beat at which a turn or step starts to go wrong before a stumble or fall. By default, about a beat before the crux. */
  start?: number;
  /** Which way they fall. By default forwards out of a big travelling move, and otherwise back. */
  falls?: 'ahead' | 'back';
  /** Lets raised legs sink in mid-air, from 0 to 1. For leaps that take off and land with the legs already wide. */
  droop?: number;
}

/** How badly each kind of mistake spoils the move that leads to it. */
interface Severity {
  /** Degrees the whole body ends up off its axis. */
  tip: number;
  /** Turns and steps: how long before the crux it starts, and how many beats the move then runs on for. */
  before: number;
  runOn: number;
  /** Leaps and jumps: share of the height, of the open shape, and of the distance and rotation. */
  height: number;
  open: number;
  reach: number;
  /** Beats by which they land early. */
  early: number;
  /** Degrees the knees give way. */
  buckle: number;
  /** How far the arms are thrown out of position. */
  flail: number;
}
const SEVERITY: Record<Exclude<Outcome, 'clean'>, Severity> = {
  wobble: { tip: 8, before: 0.8, runOn: 1.6, height: 0.8, open: 0.8, reach: 0.92, early: 0.06, buckle: 6, flail: 0.3 },
  stumble: { tip: 17, before: 0.95, runOn: 0.75, height: 0.58, open: 0.55, reach: 0.76, early: 0.14, buckle: 16, flail: 0.65 },
  fall: { tip: 28, before: 1.05, runOn: 0.5, height: 0.42, open: 0.38, reach: 0.6, early: 0.2, buckle: 26, flail: 0.9 },
};

/** Which way they go: sideways into a wobble, ahead into a stumble, and back or ahead into a fall. */
export type Way = 'sideways' | 'ahead' | 'back';
const FORWARD: Record<Way, number> = { sideways: 0.15, ahead: 0.85, back: -0.75 };

/** A move going wrong. All beats are counted from the start of the move. */
export interface Flaw {
  /** The last moment that still looks like the clean move. */
  start: number;
  /** When the wobble, stumble or fall takes over. */
  breaks: number;
  /** 1 if they tip to their left, -1 to their right. */
  side: 1 | -1;
  /** The spoiled move. It never recovers by itself, so it can be asked for at any later beat. */
  sample(beat: number, out: Sample): Sample;
}

/**
 * Spoils a move from around its middle, using nothing but the move itself. A turn or a step runs
 * down and tips over before it is finished. A leap or jump takes off weakly, so it stays low,
 * closes up, falls short and comes down early and uneven.
 *
 * @param lean sends them a little further ahead (up to 0.3) or back, so no two dancers match
 */
export function spoil(clip: Clip, mirrored: boolean, outcome: Exclude<Outcome, 'clean'>, way: Way, side: 1 | -1, lean: number, rng: Rng): Flaw {
  const s = SEVERITY[outcome];
  const own = clip.flaw ?? {};
  const vary = (amount: number) => 1 + (rng() * 2 - 1) * amount;
  const ahead = FORWARD[way] + lean;
  const across = side * Math.sqrt(Math.max(0.1, 1 - ahead * ahead));
  const tip = s.tip * vary(0.15);
  const flail = s.flail * vary(0.2);
  const buckle = s.buckle * vary(0.2);

  /** Off balance by `amount`: tipping, arms thrown out to save it, one knee giving more than the other. */
  const unbalance = (pose: FlatPose, amount: number, knees: number) => {
    pose[AT.lean] += tip * ahead * amount;
    pose[AT.lean + 1] += tip * across * amount;
    // The head and chest fight to stay upright.
    pose[AT.spine] -= tip * ahead * amount * 0.25;
    pose[AT.spine + 1] -= tip * across * amount * 0.5;
    const [low, high] = side > 0 ? [AT.armL, AT.armR] : [AT.armR, AT.armL];
    throwArm(pose, low, 34, 58, flail * amount);
    throwArm(pose, high, 8, 128, flail * amount);
    const [weak, strong] = side > 0 ? [AT.legL, AT.legR] : [AT.legR, AT.legL];
    bend(pose, weak, buckle * knees);
    bend(pose, strong, buckle * knees * 0.55);
  };

  const hop = clip.hops.at(-1);
  if (!hop) {
    const start = ((outcome !== 'wobble' && own.start) || clip.crux - s.before) + (rng() - 0.5) * 0.16;
    const runOn = s.runOn * vary(0.12);
    const breaks = Math.min(clip.crux, start + s.before);
    return {
      start,
      breaks,
      side,
      sample(beat, out) {
        const over = beat - start;
        if (over <= 0) return clip.sample(beat, mirrored, out);
        clip.sample(start + runOn * (1 - Math.exp(-over / runOn)), mirrored, out);
        const amount = smooth(over / (breaks - start + 0.25));
        unbalance(out.pose, amount, amount);
        return out;
      },
    };
  }

  const { from, to } = hop;
  const lands = to - s.early * vary(0.25);
  const height = hop.height * s.height * vary(0.08);
  const reach = s.reach * vary(0.05);
  const takeOff = clip.sample(from, mirrored, newSample());
  const landing = clip.sample(to, mirrored, newSample());
  const between = new Float64Array(POSE_SIZE);
  const landed = (landing.go - takeOff.go) * reach;
  // They come down still moving, and slide or run on to a stop.
  const speed = landed / (lands - from);

  const shape = (beat: number, out: Sample): Sample => {
    const u = Math.min(1, (beat - from) / (lands - from));
    const after = Math.max(0, beat - lands);
    clip.sample(from + (to - from) * u + 0.3 * (1 - Math.exp(-after / 0.3)), mirrored, out);
    if (u < 1) {
      // Pull the shape back towards a plain hop from the take-off to the landing.
      blend(between, takeOff.pose, landing.pose, u);
      blend(out.pose, between, out.pose, s.open);
      const sunk = 1 - (own.droop ?? 0) * (1 - s.open) * Math.sin(Math.PI * u);
      for (const leg of [AT.legL, AT.legR]) {
        out.pose[leg] *= sunk;
        out.pose[leg + 1] *= sunk;
      }
    }
    if (clip.rotation) out.yaw = takeOff.yaw + (out.yaw - takeOff.yaw) * reach;
    out.go = takeOff.go + (out.go - takeOff.go) * reach + speed * 0.16 * (1 - Math.exp(-after / 0.16));
    unbalance(out.pose, smooth(u * 1.05), smooth(after / 0.3));
    return out;
  };
  const rise = [from, lands].map((beat) => floorHeight(shape(beat, newSample()).pose));
  return {
    start: from,
    breaks: lands,
    side,
    sample(beat, out) {
      if (beat <= from) return clip.sample(beat, mirrored, out);
      shape(beat, out);
      out.airborne = beat < lands;
      const u = (beat - from) / (lands - from);
      if (out.airborne) out.airHeight = rise[0] + (rise[1] - rise[0]) * u + 4 * height * u * (1 - u);
      return out;
    },
  };
}

function throwArm(pose: FlatPose, arm: number, forward: number, out: number, amount: number): void {
  pose[arm] += (forward - pose[arm]) * amount;
  pose[arm + 1] += (out - pose[arm + 1]) * amount;
  pose[arm + 2] *= 1 - amount;
  pose[arm + 3] += (26 - pose[arm + 3]) * amount;
}

/** Lets a knee give, keeping the foot under the hip. */
export function bend(pose: FlatPose, leg: number, degrees: number): void {
  pose[leg] += degrees;
  pose[leg + 3] += degrees * 2;
}
