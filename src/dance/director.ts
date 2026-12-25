import { Vector3 } from 'three';
import { createRng, mixSeed } from '../core/rng';
import { WORST_TIMING } from '../core/timing';
import type { Outcome } from '../core/types';
import { makeClip, newSample, type Clip, type Sample } from './clip';
import { applyConfusion, between, hesitate, whereToLook, type Lateness } from './confusion';
import { bend, spoil, type Flaw } from './flaws';
import { formation, type Spot } from './formation';
import { applyStumble, applyWobble, FALLEN_BACK, FALLEN_FORWARD, WOBBLE_LEAD } from './mistakes';
import { AT, blend, smooth, type FlatPose } from './pose';
import { floorHeight, Skeleton } from './skeleton';

export const COUNT_IN = 4;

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
  /** Who does not know the move, one per dancer. */
  confused?: readonly boolean[];
}

/** The pose that finishes a routine. Its clip ends held, not back in neutral. */
export interface RoutineEnding {
  clip: Clip;
  timing?: readonly number[];
  confused?: readonly boolean[];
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

/** One dancer's mistake in one move. Beats are counted from the start of the performance. */
interface Mistake {
  outcome: Exclude<Outcome, 'clean'>;
  flaw: Flaw;
  /** How far ahead of (or behind) the usual direction this dancer tips. */
  lean: number;
  start: number;
  breaks: number;
  /** Beats between which they get back into the routine: up on their feet, facing front, on their spot. */
  recovers: number;
  end: number;
  /** Down on hands and knees, not sat back. */
  forward: boolean;
  /** Whole turns between where the spoiled move stops and where the clean one ends, so they face front by the shorter way. */
  missedTurns: number;
  /** Height of the hips as a fall begins, and once they are down. */
  hips: [number, number];
}

/**
 * Lays a routine out over time and says where every dancer is at any beat.
 * It has no clock and rolls no dice while playing, so playback is just "ask for this beat, draw it".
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
  private readonly broken = newSample();

  constructor(
    steps: readonly RoutineStep[],
    private readonly spots: readonly Spot[] = formation(4),
    private readonly ending?: RoutineEnding,
    /** Varies which way and when mistakes go wrong. */
    seed = 0,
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
    this.mistakes = this.segments.map((_, i) => spots.map((_, dancer) => this.plan(i, dancer, seed)));
    this.lateness = spots.map((_, dancer) => {
      const points: Lateness[] = [{ beat: COUNT_IN - 1, late: 0 }];
      for (const { start: at, clip, timing, confused } of this.segments) {
        const late = timing?.[dancer] ?? 0;
        // Someone who has just been copying hurries to be ready for a move they know.
        const hurries = !confused?.[dancer] && points.at(-1)!.late > WORST_TIMING;
        if (confused?.[dancer]) points.push(...hesitate(at, late, points.at(-1)!));
        points.push({ beat: at + clip.onset + late, late, steady: hurries }, { beat: at + Math.max(clip.accent, clip.crux) + late, late });
      }
      const last = ending?.timing?.[dancer] ?? 0;
      if (ending?.confused?.[dancer]) points.push(...hesitate(this.endStart, last, points.at(-1)!));
      points.push(...this.finalLateness(last));
      return points;
    });
  }
  private readonly endCentre: number;
  private readonly mistakes: readonly (Mistake | undefined)[][];
  /** For each dancer, how late they are at key moments. In between, it glides from one to the next. */
  private readonly lateness: readonly (readonly Lateness[])[];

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
    const through = (beat - a.beat) / (b.beat - a.beat);
    return beat - (a.late + (b.late - a.late) * (b.steady ? through : smooth(through)));
  }

  /** Forgets a dancer's mistake in a move they were not dancing, so they do not get up from a fall nobody saw. */
  forgive(index: number, dancer: number): void {
    this.mistakes[index][dancer] = undefined;
  }

  /** Index of the move being danced, or -1 during the count-in and ending. */
  moveAt(beat: number): number {
    return beat >= this.endStart ? -1 : this.segments.findLastIndex((s) => beat >= s.start);
  }

  /** Whether a dancer is lost at this beat: from when they stop to look round until they have copied the move or hit the ending. */
  isConfused(dancer: number, beat: number): boolean {
    const parts = [...this.segments, ...(this.ending ? [{ ...this.ending, start: this.endStart }] : [])];
    return parts.some(({ start, clip, timing, confused }) => {
      const late = timing?.[dancer] ?? 0;
      return confused?.[dancer] && beat > start + late - 0.75 && beat < start + Math.max(clip.accent, clip.crux) + late;
    });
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
    return this.ending?.timing ?? this.spots.map(() => 0);
  }

  /** Centre of the group, for the camera. */
  centreAt(beat: number): number {
    return this.base(beat, this.sample).x;
  }

  /** Decides how a mistake will look, or returns nothing if the dancer is clean. */
  private plan(index: number, dancer: number, seed: number): Mistake | undefined {
    const { clip, mirrored, start, outcomes } = this.segments[index];
    const outcome = outcomes?.[dancer];
    if (!outcome || outcome === 'clean') return undefined;
    // Neighbours go opposite ways, and one of each pair tips further ahead, so two people missing the same move never match.
    const first = createRng(mixSeed(seed, index))() < 0.5 ? 1 : -1;
    const side = (dancer % 2 ? -first : first) as 1 | -1;
    // Falling out of a big travelling move pitches them forward; otherwise they sit down hard.
    const forward = clip.flaw?.falls ? clip.flaw.falls === 'ahead' : clip.travel > 1.8;
    const way = outcome === 'wobble' ? 'sideways' : outcome === 'stumble' || forward ? 'ahead' : 'back';
    const rng = createRng(mixSeed(seed, index, dancer + 1));
    const lean = (dancer & 2 ? -1 : 1) * (0.1 + 0.15 * rng());
    const flaw = spoil(clip, mirrored, outcome, way, side, lean, rng);
    const crux = start + clip.crux;
    const breaks = start + flaw.breaks;
    const up = Math.max(crux + 1.3, start + clip.beats - 0.1);
    const [recovers, end] = { wobble: [crux + 0.05, crux + 1.65], stumble: [breaks + 0.6, breaks + 2], fall: [up, up + 1.3] }[outcome];
    const rotation = mirrored ? -clip.rotation : clip.rotation;
    const stopped = flaw.sample(recovers - start, newSample()).yaw;
    const hips: [number, number] = [floorHeight(flaw.sample(flaw.breaks, newSample()).pose), floorHeight((forward ? FALLEN_FORWARD : FALLEN_BACK)[side])];
    return { outcome, flaw, lean, hips, start: start + flaw.start, breaks, recovers, end, forward, missedTurns: 360 * Math.round((rotation - stopped) / 360) };
  }

  place(dancer: number, musicBeat: number, out: Placement): Placement {
    const beat = this.ownBeat(dancer, musicBeat);
    const spot = this.spots[dancer];
    const base = this.base(beat, this.sample);
    let { x, z, yaw } = base;
    let lurch = 0;
    let { airborne, airHeight } = this.sample;
    /** How much of the height above the floor is theirs: none while they are down and the others jump. */
    let lift = 1;
    out.pose.set(this.sample.pose);

    const index = this.segments.findLastIndex((s) => beat >= s.start);
    // A mistake near the end of a move runs on into the next one, so look at both.
    for (const i of [index, index - 1]) {
      const mistake = this.mistakes[i]?.[dancer];
      if (!mistake || beat <= mistake.start || beat >= mistake.end) continue;
      const { flaw, outcome } = mistake;
      const segment = this.segments[i];
      const broken = flaw.sample(beat - segment.start, this.broken);
      // From the spoiled move, through the mistake, straight back to wherever the routine has got to.
      const back = smooth((beat - mistake.recovers) / (mistake.end - mistake.recovers));
      if (back === 0) ({ airborne, airHeight } = broken);
      else lift *= back;
      blend(out.pose, broken.pose, out.pose, back);
      const rotation = segment.mirrored ? -segment.clip.rotation : segment.clip.rotation;
      const facing = yaw + (beat < segment.start + segment.clip.beats ? 0 : rotation) - mistake.missedTurns;
      yaw = broken.yaw + (facing - broken.yaw) * back;
      const at = segment.from + broken.go;
      x = at + (x - at) * back;
      z = broken.forward + (z - broken.forward) * back;

      const since = beat - mistake.breaks;
      if (outcome === 'wobble') applyWobble(out.pose, since + WOBBLE_LEAD, flaw.side);
      if (outcome === 'stumble') lurch += applyStumble(out.pose, since, flaw.side, mistake.lean);
      if (outcome === 'fall' && since > 0) {
        const falling = Math.min(1, since / 0.75);
        const down = beat < mistake.recovers ? falling * falling : 1 - back;
        blend(out.pose, out.pose, (mistake.forward ? FALLEN_FORWARD : FALLEN_BACK)[flaw.side], down);
        if (falling < 1) this.sink(out.pose, mistake.hips[0] + (mistake.hips[1] - mistake.hips[0]) * down, 80 * (1 - down));
      }
    }

    for (const i of [index + 1, index]) this.puzzle(i, dancer, musicBeat, beat, out.pose);

    this.skeleton.pose(out.pose);
    const offset = this.skeleton.floorOffset(out.pose, this.offset);
    const height = airborne ? Math.max(airHeight, offset.y) : offset.y;
    const r = (yaw * Math.PI) / 180;
    const dz = offset.z + lurch;
    out.x = spot.x + x + offset.x * Math.cos(r) + dz * Math.sin(r);
    out.z = spot.z + z - offset.x * Math.sin(r) + dz * Math.cos(r);
    out.y = offset.y + (height - offset.y) * lift;
    out.yaw = yaw;
    return out;
  }

  /** Shows a dancer who does not know a move, or the ending, looking to the others and copying them. */
  private puzzle(index: number, dancer: number, musicBeat: number, beat: number, pose: FlatPose): void {
    const last = index === this.segments.length;
    const part = last ? this.ending && { ...this.ending, start: this.endStart } : this.segments[index];
    if (!part?.confused?.[dancer]) return;
    const { start, clip } = part;
    const sets = start + (part.timing?.[dancer] ?? 0);
    const lost = between(musicBeat, sets - 1.15, sets - 0.4, sets - 0.1, sets + 0.85);
    const lands = start + Math.max(clip.accent, clip.crux);
    // A mistake takes over from the copying. The ending has none, and they hold it as they found it.
    const mistake = last ? undefined : this.mistakes[index]?.[dancer];
    const until = mistake ? Math.max(start + 0.5, Math.min(mistake.start, lands - 0.4)) : lands - 0.1;
    const copying = last ? 0.8 * smooth(beat - start) : between(beat, start, start + 0.8, until, until + (mistake ? 0.4 : 0.8));
    if (lost <= 0 && copying <= 0) return;
    const hop = clip.hops.find((h) => beat > start + h.from && beat < start + h.to);
    const air = hop ? Math.sin((Math.PI * (beat - start - hop.from)) / (hop.to - hop.from)) : 0;
    applyConfusion(pose, lost, copying, whereToLook(this.spots, dancer, part.confused), air, musicBeat - start, dancer % 2 ? -1 : 1);
  }

  /** Bends the knees just enough, up to `most` degrees, to bring the hips down to a height, so nobody straightens up halfway through a fall. */
  private sink(pose: FlatPose, height: number, most: number): void {
    const hips = () => {
      this.skeleton.pose(pose);
      return this.skeleton.floorOffset(pose, this.offset).y;
    };
    // Look for the smallest bend that will do, first roughly and then finely.
    let bent = 0;
    const bendTo = (degrees: number) => {
      bendBoth(pose, degrees - bent);
      bent = degrees;
    };
    while (bent < most && hips() > height) bendTo(Math.min(most, bent + 5));
    if (!bent || hips() > height) return;
    for (let step = 2.5; step > 0.05; step /= 2) bendTo(Math.min(most, Math.max(0, bent + (hips() > height ? step : -step))));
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

function bendBoth(pose: FlatPose, degrees: number): void {
  bend(pose, AT.legL, degrees);
  bend(pose, AT.legR, degrees);
}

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
