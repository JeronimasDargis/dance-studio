import { Vector3 } from 'three';
import type { Outcome } from '../core/types';
import { makeClip, newSample, type Clip, type Sample } from './clip';
import { applyStumble, applyWobble, FALLEN_BACK, FALLEN_FORWARD, WOBBLE_LEAD } from './mistakes';
import { AT, blend, smooth, type FlatPose } from './pose';
import { Skeleton } from './skeleton';

export const COUNT_IN = 4;

/** Two staggered rows, far enough apart for a full split without touching. */
export const FORMATION: readonly { x: number; z: number }[] = [
  { x: -2.4, z: 1.05 },
  { x: -0.8, z: -1.15 },
  { x: 0.8, z: 1.05 },
  { x: 2.4, z: -1.15 },
];

/** Beats from the end of the last move by which everyone has settled into their timing for the ending. */
const GATHER = 2;
/** Standing in the neutral pose, facing front. */
const STAND = makeClip(1, { keys: [] });

export interface RoutineStep {
  clip: Clip;
  /** One per dancer. Left out when nobody makes mistakes, as in the move preview. */
  outcomes?: readonly Outcome[];
  /** Beats behind the music (positive) or ahead of it, one per dancer. */
  timing?: readonly number[];
}

/** The pose that finishes a routine. Its clip ends held, not back in neutral. */
export interface RoutineEnding {
  clip: Clip;
  timing?: readonly number[];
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
  /** Beat at which the last move is over and the ending begins. */
  readonly endStart: number;
  /** Beat at which the ending is hit, for a dancer who is on time. */
  readonly hitBeat: number;
  readonly totalBeats: number;
  private readonly skeleton = new Skeleton();
  private readonly offset = new Vector3();
  private readonly sample = newSample();
  private readonly frozen = newSample();

  constructor(
    steps: readonly RoutineStep[],
    private readonly formation: readonly { x: number; z: number }[] = FORMATION,
    private readonly ending?: RoutineEnding,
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
    this.endStart = start;
    this.hitBeat = start + (ending?.clip.accent ?? 0);
    this.totalBeats = start + (ending?.clip.beats ?? 0);
    this.endCentre = centre;
    this.lateness = formation.map((_, dancer) => [
      { beat: COUNT_IN - 1, late: 0 },
      ...this.segments.flatMap(({ start: at, clip, timing }) => {
        const late = timing?.[dancer] ?? 0;
        return [
          { beat: at + clip.onset + late, late },
          { beat: at + Math.max(clip.accent, clip.crux) + late, late },
        ];
      }),
      ...this.finalLateness(ending?.timing?.[dancer] ?? 0),
    ]);
  }
  private readonly endCentre: number;
  /** For each dancer, how late they are at key moments. In between, it glides from one to the next. */
  private readonly lateness: readonly (readonly { beat: number; late: number }[])[];

  private finalLateness(late: number): { beat: number; late: number }[] {
    return [
      { beat: this.endStart + GATHER + late, late },
      { beat: this.hitBeat + Math.max(late, 0) + 1, late },
    ];
  }

  /**
   * The beat this dancer has got to. Everything they do, mistakes included, runs on this, so a late
   * dancer is late as a whole rather than out of joint. Lateness is held steady while a move is
   * danced and changes only in the quiet steps between moves. It is always measured from the
   * music, so it never builds up.
   */
  ownBeat(dancer: number, beat: number): number {
    const points = this.lateness[dancer];
    const next = points.findIndex((p) => p.beat > beat);
    if (next === 0) return beat;
    if (next < 0) return beat - points[points.length - 1].late;
    const [a, b] = [points[next - 1], points[next]];
    return beat - (a.late + (b.late - a.late) * smooth((beat - a.beat) / (b.beat - a.beat)));
  }

  /** Index of the move being danced, or -1 during the count-in and ending. */
  moveAt(beat: number): number {
    return beat >= this.endStart ? -1 : this.segments.findLastIndex((s) => beat >= s.start);
  }

  /** Beat at which mistakes in a move show, for a dancer who is on time. */
  cruxBeat(index: number): number {
    return this.segments[index].start + this.segments[index].clip.crux;
  }

  /** Beat at which a move is judged: once the last dancer has finished it. */
  judgedBeat(index: number): number {
    const { start, clip, timing = [] } = this.segments[index];
    return start + Math.max(clip.accent, clip.crux) + Math.max(0, ...timing);
  }

  /** Beat by which every dancer has hit the ending. */
  get endingJudged(): number {
    return this.hitBeat + Math.max(0, ...this.endingTiming);
  }

  /** How late each dancer hits the ending. */
  get endingTiming(): readonly number[] {
    return this.ending?.timing ?? this.formation.map(() => 0);
  }

  /** Centre of the group, for the camera. */
  centreAt(beat: number): number {
    return this.base(beat, this.sample).x;
  }

  place(dancer: number, musicBeat: number, out: Placement): Placement {
    const beat = this.ownBeat(dancer, musicBeat);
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
        // Measure the turn they are rejoining from the facing they get up to, or it could wrap round.
        const { clip, mirrored, start } = this.segments[i];
        if (beat < start + clip.beats) yaw -= mirrored ? -clip.rotation : clip.rotation;
        x = fell.x + (x - fell.x) * rising;
        yaw = beat < fall.up ? fellYaw : fellYaw + (yaw - fellYaw) * rising;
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
    out.z = spot.z + base.z - offset.x * Math.sin(r) + dz * Math.cos(r);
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
  private base(beat: number, sample: Sample): { x: number; z: number; yaw: number } {
    const segment = this.segments.findLast((s) => beat >= s.start);
    if (beat >= this.endStart || !segment) {
      const over = beat >= this.endStart;
      const clip = (over && this.ending?.clip) || STAND;
      clip.sample(over && this.ending ? beat - this.endStart : 0, false, sample);
      return { x: (over ? this.endCentre : 0) + sample.go, z: sample.forward, yaw: sample.yaw };
    }
    segment.clip.sample(beat - segment.start, segment.mirrored, sample);
    return { x: segment.from + sample.go, z: sample.forward, yaw: sample.yaw };
  }
}

/** The same direction expressed between -180 and 180. */
const nearZero = (angle: number) => angle - 360 * Math.round(angle / 360);

/** Standing about in the studio: breathing, small shifts of weight, looking around. */
export function idle(pose: FlatPose, seconds: number, dancer: number): void {
  STAND.sample(0, false, { ...newSample(), pose });
  const t = seconds + dancer * 1.7;
  pose[AT.spine] += 1.5 * Math.sin(t * 1.6);
  pose[AT.spine + 1] += 2.5 * Math.sin(t * 0.55);
  pose[AT.head + 1] += 22 * Math.sin(t * 0.37 + dancer) * smooth(Math.sin(t * 0.23) + 0.6);
  pose[AT.head] += 3 * Math.sin(t * 0.8);
  pose[AT.armL + 1] += 3 * Math.sin(t * 1.6);
  pose[AT.armR + 1] += 3 * Math.sin(t * 1.6);
}
