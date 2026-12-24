import { Vector3 } from 'three';
import type { Outcome } from '../core/types';
import { makeClip, newSample, type Clip, type Sample } from './clip';
import { applyStumble, applyWobble, FALLEN_BACK, FALLEN_FORWARD, WOBBLE_LEAD } from './mistakes';
import { plant } from './plant';
import { AT, blend, smooth, type FlatPose } from './pose';
import { ARMS, both } from './poses';
import { Skeleton } from './skeleton';

export const COUNT_IN = 4;

/** Two staggered rows, far enough apart for a full split without touching. */
export const FORMATION: readonly { x: number; z: number }[] = [
  { x: -2.25, z: 0.7 },
  { x: -0.75, z: -0.9 },
  { x: 0.75, z: 0.7 },
  { x: 2.25, z: -0.9 },
];

const BOW = makeClip(5, {
  crux: 5,
  keys: [
    { at: 0.8, ...both(ARMS.second) },
    { at: 1.6, legL: plant(0.74, 0.16, -0.04, 35), legR: plant(0.74, -0.2, -0.1, 40, 0.8), ...both([30, 62, 0, 14]), spine: [30, 0, 0], head: [24, 0, 0] },
    { at: 2.4, legL: plant(0.74, 0.16, -0.04, 35), legR: plant(0.74, -0.2, -0.1, 40, 0.8), ...both([30, 62, 0, 14]), spine: [30, 0, 0], head: [24, 0, 0] },
    { at: 3.4, ...both([165, 34, 0, 6]), head: [-8, 0, 0] },
    { at: 4.2, ...both([165, 34, 0, 6]), head: [-8, 0, 0] },
  ],
});

export interface RoutineStep {
  clip: Clip;
  /** One per dancer. Left out when nobody makes mistakes, as in the move preview. */
  outcomes?: readonly Outcome[];
}

interface Segment extends RoutineStep {
  start: number;
  /** Centre of the formation when the move starts. */
  from: number;
  mirrored: boolean;
}

/** Where a dancer is and what shape they are in at one instant. */
export interface Placement {
  pose: FlatPose;
  x: number;
  y: number;
  z: number;
  /** Degrees. 0 faces the audience, positive turns to the dancer's left. */
  yaw: number;
}

export const newPlacement = (): Placement => ({ pose: newSample().pose, x: 0, y: 0, z: 0, yaw: 0 });

interface Fall {
  start: number;
  /** Beat at which they begin to get up. */
  up: number;
  end: number;
}

/**
 * Lays a routine out over time and says where every dancer is at any beat.
 * It has no clock and no randomness, so playback is just "ask for this beat, draw it".
 */
export class Director {
  readonly segments: readonly Segment[];
  readonly bowStart: number;
  readonly totalBeats: number;
  private readonly skeleton = new Skeleton();
  private readonly offset = new Vector3();
  private readonly sample = newSample();
  private readonly frozen = newSample();

  constructor(
    steps: readonly RoutineStep[],
    private readonly formation: readonly { x: number; z: number }[] = FORMATION,
  ) {
    let start = COUNT_IN;
    let centre = 0;
    this.segments = steps.map((step) => {
      // Travel whichever way keeps the group nearer the middle of the stage.
      const mirrored = Math.abs(centre - step.clip.travel) < Math.abs(centre + step.clip.travel);
      const segment = { ...step, start, from: centre, mirrored };
      start += step.clip.beats;
      centre += mirrored ? -step.clip.travel : step.clip.travel;
      return segment;
    });
    this.bowStart = start;
    this.totalBeats = start + BOW.beats;
    this.endCentre = centre;
  }
  private readonly endCentre: number;

  /** Index of the move being danced, or -1 during the count-in and bow. */
  moveAt(beat: number): number {
    return beat >= this.bowStart ? -1 : this.segments.findLastIndex((s) => beat >= s.start);
  }

  /** Beat at which a move's points are given and its mistakes show. */
  cruxBeat(index: number): number {
    return this.segments[index].start + this.segments[index].clip.crux;
  }

  /** Centre of the group, for the camera. */
  centreAt(beat: number): number {
    return this.base(beat, this.sample).x;
  }

  place(dancer: number, beat: number, out: Placement): Placement {
    const spot = this.formation[dancer];
    const base = this.base(beat, this.sample);
    let { x } = base;
    let yaw = base.yaw;
    let forward = 0;
    let down = 0;
    out.pose.set(this.sample.pose);

    const index = this.segments.findLastIndex((s) => beat >= s.start);
    // A mistake near the end of a move runs on into the next one, so look at both.
    for (const i of [index - 1, index]) {
      const outcome = this.segments[i]?.outcomes?.[dancer];
      if (!outcome || outcome === 'clean') continue;
      const since = beat - this.cruxBeat(i);
      if (outcome === 'wobble') applyWobble(out.pose, since + WOBBLE_LEAD, dancer);
      if (outcome === 'stumble') forward += applyStumble(out.pose, since);
      if (outcome === 'fall' && since >= 0) {
        const fall = this.fallTiming(i);
        if (beat >= fall.end) continue;
        const rising = smooth((beat - fall.up) / (fall.end - fall.up));
        const falling = Math.min(1, (beat - fall.start) / 0.75);
        down = beat < fall.up ? falling * falling : 1 - rising;
        // They stop where they fell, then catch the others up as they stand.
        const fell = this.base(fall.start + 0.3 * smooth(falling), this.frozen);
        if (beat < fall.up) out.pose.set(this.frozen.pose);
        const fellYaw = nearZero(fell.yaw);
        x = fell.x + (x - fell.x) * rising;
        yaw = beat < fall.up ? fellYaw : fellYaw + (nearZero(yaw) - fellYaw) * rising;
        // Falling out of a big travelling move pitches them forward; otherwise they sit down hard.
        const shape = this.segments[i].clip.travel > 1.8 ? FALLEN_FORWARD : FALLEN_BACK;
        blend(out.pose, out.pose, shape, down);
      }
    }

    this.skeleton.pose(out.pose);
    const offset = this.skeleton.floorOffset(out.pose, this.offset);
    const height = this.sample.airborne ? Math.max(this.sample.airHeight, offset.y) : offset.y;
    const r = (yaw * Math.PI) / 180;
    const dz = offset.z + forward;
    out.x = spot.x + x + offset.x * Math.cos(r) + dz * Math.sin(r);
    out.z = spot.z - offset.x * Math.sin(r) + dz * Math.cos(r);
    out.y = height + (offset.y - height) * down;
    out.yaw = yaw;
    return out;
  }

  private fallTiming(index: number): Fall {
    const start = this.cruxBeat(index);
    const segment = this.segments[index];
    const up = Math.max(start + 1.3, segment.start + segment.clip.beats - 0.1);
    return { start, up, end: up + 1.3 };
  }

  /** The routine as danced perfectly. Fills `sample` and returns position and facing. */
  private base(beat: number, sample: Sample): { x: number; yaw: number } {
    const segment = this.segments.findLast((s) => beat >= s.start);
    if (beat >= this.bowStart || !segment) {
      BOW.sample(beat >= this.bowStart ? beat - this.bowStart : 0, false, sample);
      return { x: beat >= this.bowStart ? this.endCentre : 0, yaw: sample.yaw };
    }
    segment.clip.sample(beat - segment.start, segment.mirrored, sample);
    return { x: segment.from + sample.go, yaw: sample.yaw };
  }
}

/** The same direction expressed between -180 and 180. */
const nearZero = (angle: number) => angle - 360 * Math.round(angle / 360);

/** Standing about in the studio: breathing, small shifts of weight, looking around. */
export function idle(pose: FlatPose, seconds: number, dancer: number): void {
  BOW.sample(0, false, { pose, yaw: 0, go: 0, airHeight: 0, airborne: false });
  const t = seconds + dancer * 1.7;
  pose[AT.spine] += 1.5 * Math.sin(t * 1.6);
  pose[AT.spine + 1] += 2.5 * Math.sin(t * 0.55);
  pose[AT.head + 1] += 22 * Math.sin(t * 0.37 + dancer) * smooth(Math.sin(t * 0.23) + 0.6);
  pose[AT.head] += 3 * Math.sin(t * 0.8);
  pose[AT.armL + 1] += 3 * Math.sin(t * 1.6);
  pose[AT.armR + 1] += 3 * Math.sin(t * 1.6);
}
