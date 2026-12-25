import { Vector3 } from 'three';
import type { MischiefKind } from '../core/mischief';
import type { Director, Placement } from './director';
import type { Spot } from './formation';
import { AT, blend, flatten, smooth, type FlatPose } from './pose';
import { NEUTRAL } from './poses';
import { Skeleton } from './skeleton';

/** Something a dancer does in class instead of dancing. Beats are counted from the start of the music. */
export interface Act {
  /** `giggle` is being distracted by someone else, and `leave` is walking out, which has no end. */
  does: MischiefKind | 'giggle' | 'leave';
  from: number;
  to: number;
  /** Who they do it to or are looking at, by place, or null for nobody. */
  at: number | null;
}

/** Beats they take to stop dancing and start messing about, and to get back to it. */
const STARTS = 0.5;
const STOPS = 0.8;
/** Metres walked in a beat by someone sent out, after a beat to take it in. */
const WALK = 0.72;
const TAKES_IN = 1;
const STILL = flatten(NEUTRAL);

const arm = (pose: FlatPose, at: number, angles: readonly number[]) => angles.forEach((angle, i) => (pose[at + i] = angle));
const degrees = (dx: number, dz: number) => (Math.atan2(dx, dz) * 180) / Math.PI;
/** The shorter way round between two directions. */
const turnTo = (from: number, to: number) => ((((to - from) % 360) + 540) % 360) - 180;

/** Walking on the spot, `amount` from 0 to 1, at a point through the stride. */
function step(pose: FlatPose, stride: number, amount: number): void {
  for (const [leg, swing, at] of [[AT.legL, AT.armR, 0], [AT.legR, AT.armL, Math.PI]] as const) {
    const s = Math.sin(stride + at);
    pose[leg] += 24 * s * amount;
    pose[leg + 3] += (8 + 34 * Math.max(0, Math.cos(stride + at))) * amount;
    pose[swing] += 16 * s * amount;
  }
}

/** Shapes the body for one kind of messing about. `look` is where the other person is, in degrees to the dancer's left of where they face. */
function shape(pose: FlatPose, does: Act['does'], beats: number, look: number, side: 1 | -1): void {
  const beat = Math.sin(beats * Math.PI * 2);
  const slow = Math.sin(beats * Math.PI);
  const [near, far] = look >= 0 ? [AT.armL, AT.armR] : [AT.armR, AT.armL];
  pose[AT.head + 1] = Math.max(-60, Math.min(60, look));
  if (does === 'chat') {
    // One hand up beside the mouth, the other opening and shutting like a beak.
    arm(pose, far, [62, 18, 62, 128]);
    arm(pose, near, [52 + 8 * beat, 30, 10, 78 + 24 * beat]);
    pose[AT.head] = 8 * beat;
    pose[AT.head + 2] = 10 * slow;
    pose[AT.spine] = 10;
  } else if (does === 'faces') {
    // Hands up at the ears like antlers, waggling, with knees bent and hips swinging.
    for (const a of [AT.armL, AT.armR]) arm(pose, a, [18, 104 + 10 * beat, -40, 118 + 18 * beat]);
    pose[AT.head + 2] = 20 * slow;
    pose[AT.head] = -8;
    pose[AT.spine] = 16;
    pose[AT.spine + 1] = 14 * slow;
    pose[AT.lean + 1] = -5 * slow;
    for (const leg of [AT.legL, AT.legR]) {
      pose[leg] += 20;
      pose[leg + 1] += 9;
      pose[leg + 3] += 40;
    }
  } else if (does === 'poke') {
    // Leaning over with one finger out, jabbing, and the other hand on the hip.
    const jab = Math.max(0, beat);
    arm(pose, near, [30, 62 + 14 * jab, 0, 62 - 58 * jab]);
    arm(pose, far, [-22, 48, 48, 96]);
    pose[AT.spine + 1] = (look >= 0 ? 1 : -1) * (12 + 10 * jab);
    pose[AT.head] = 4 + 6 * beat;
  } else if (does === 'show-off') {
    // Flexing one arm and then the other, chest out, for an audience of one.
    const flex = slow * side;
    arm(pose, AT.armL, [0, 92 + 14 * flex, -88, 84 + 40 * Math.max(0, flex)]);
    arm(pose, AT.armR, [0, 92 - 14 * flex, -88, 84 + 40 * Math.max(0, -flex)]);
    pose[AT.head + 1] = 34 * flex;
    pose[AT.head] = -12;
    pose[AT.spine] = -10;
    pose[AT.spine + 1] = 12 * flex;
    pose[AT.lean + 1] = 4 * flex;
    pose[AT.legL + 1] += 13;
    pose[AT.legR + 1] += 13;
  } else if (does === 'giggle') {
    // Stopped to look, one hand over the mouth and shoulders shaking.
    const shake = Math.sin(beats * Math.PI * 5);
    arm(pose, near, [70, 8, 62, 122]);
    arm(pose, far, [20, 6, 70, 62]);
    pose[AT.spine] = 13 + 3 * shake;
    pose[AT.head] = 10 + 5 * shake;
    pose[AT.head + 2] = 8;
  }
}

/** Draws people messing about, being distracted and being sent out, over the dance they should be doing. */
export class Antics {
  private readonly skeleton = new Skeleton();
  private readonly offset = new Vector3();
  private readonly pose = STILL.slice();
  /** Between this row and the one behind, for someone walking out past the others. */
  private readonly gap: number;

  constructor(
    private readonly director: Director,
    private readonly spots: readonly Spot[],
  ) {
    const depths = [...new Set(spots.map((s) => s.z))].sort((a, b) => a - b);
    this.gap = Math.min(1.1, ...depths.slice(1).map((z, i) => z - depths[i])) / 2;
  }

  /** How far a dancer is from dancing: 0 is dancing, 1 is not at all. */
  static strength(act: Act, beat: number): number {
    return smooth((beat - act.from) / STARTS) * (act.does === 'leave' ? 1 : 1 - smooth((beat - act.to) / STOPS));
  }

  /** Changes where a dancer has been placed by whatever they are up to at this beat. */
  place(dancer: number, beat: number, out: Placement, acts: readonly Act[]): void {
    for (const act of acts) {
      const strength = Antics.strength(act, beat);
      if (strength > 0) this.apply(dancer, beat, out, act, strength);
    }
  }

  private apply(dancer: number, beat: number, out: Placement, act: Act, strength: number): void {
    const { pose } = this;
    const spot = this.spots[dancer];
    const since = beat - act.from;
    pose.set(STILL);
    let x = spot.x + this.director.centreAt(act.does === 'leave' ? act.from : beat);
    let { z } = spot;
    let yaw = 0;
    if (act.does === 'leave') {
      // Out by the nearer side, behind the rest of the row, with one look back.
      const way = Math.abs(x) > 0.1 ? Math.sign(x) : 1;
      const walked = WALK * Math.max(0, since - TAKES_IN);
      x += way * walked;
      z -= this.gap * smooth(walked / 1.2);
      yaw = way * 90 * smooth((since - 0.5) / 0.8);
      const back = smooth((since - 4) / 0.6) * (1 - smooth((since - 5.6) / 0.6));
      step(pose, walked * 5.2, smooth((since - TAKES_IN) / 0.5));
      pose[AT.spine] = 17;
      pose[AT.head] = 34 * (1 - 0.8 * back);
      pose[AT.head + 1] = -way * 62 * back;
      for (const a of [AT.armL, AT.armR]) pose[a] *= 0.5;
    } else {
      const other = act.at === null ? null : this.spots[act.at];
      const towards = other ? degrees(other.x - spot.x, other.z - spot.z) : 0;
      // They turn to the other person, but never so far that the audience cannot see what they are up to.
      const most = { chat: 58, faces: 10, poke: 12, 'show-off': 0, giggle: 38 }[act.does];
      yaw = Math.max(-most, Math.min(most, towards));
      if (act.does === 'show-off') z += 0.5 * strength;
      shape(pose, act.does, since, turnTo(yaw, towards), dancer % 2 ? -1 : 1);
      // The class travels as it dances, and they amble along with it.
      const speed = Math.abs(this.director.centreAt(beat + 0.15) - this.director.centreAt(beat - 0.15)) / 0.3;
      step(pose, beat * Math.PI * 2, Math.min(1, speed));
    }
    const danced = this.floor(out.pose);
    const up = out.y - danced.y;
    const mine = this.floor(pose);
    const r = (yaw * Math.PI) / 180;
    x += mine.x * Math.cos(r) + mine.z * Math.sin(r);
    z += mine.z * Math.cos(r) - mine.x * Math.sin(r);
    blend(out.pose, out.pose, pose, strength);
    out.x += (x - out.x) * strength;
    out.z += (z - out.z) * strength;
    out.yaw += turnTo(out.yaw, yaw) * strength;
    out.y = this.floor(out.pose).y + up * (1 - strength);
  }

  private floor(pose: FlatPose): Vector3 {
    this.skeleton.pose(pose);
    return this.skeleton.floorOffset(pose, this.offset).clone();
  }
}
