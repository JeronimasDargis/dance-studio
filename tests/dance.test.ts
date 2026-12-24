import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/rng';
import { rollTiming } from '../src/core/timing';
import { DEFAULT_ENDING, OPEN_PLACES, STEP_PLACES } from '../src/core/routine';
import { movePoints } from '../src/core/scoring';
import { OUTCOMES, TRICK_TYPES, type Outcome } from '../src/core/types';
import { ENDING_HIT, ENDING_HOLD, ENDINGS, getEndingClip } from '../src/data/endings';
import { getClip, getMove, MOVES } from '../src/data/moves';
import { BODY } from '../src/dance/body';
import { newSample, spotting } from '../src/dance/clip';
import { whereToLook } from '../src/dance/confusion';
import { COUNT_IN, Director, newPlacement, type Placement } from '../src/dance/director';
import { formation, reach, rows, type Spot } from '../src/dance/formation';
import { flatten, POSE_SIZE } from '../src/dance/pose';
import { NEUTRAL } from '../src/dance/poses';
import { Skeleton } from '../src/dance/skeleton';
import clean from './fixtures/clean.json';
import tricks from './fixtures/tricks.json';

const skeleton = new Skeleton();
const FORMATION = formation(4);
const v = new Vector3();

function stand(p: Placement): Skeleton {
  skeleton.pose(p.pose);
  skeleton.root.position.set(p.x, p.y, p.z);
  skeleton.root.rotation.y = (p.yaw * Math.PI) / 180;
  skeleton.root.updateMatrixWorld(true);
  return skeleton;
}
const lowest = (s: Skeleton) => Math.min(...s.contacts());

/** The parts of the body that could bump into someone else. */
function points(s: Skeleton): Vector3[] {
  const joints = [s.pelvis, s.chest, s.neck, ...s.arms.flatMap((a) => [a.elbow, a.wrist]), ...s.legs.flatMap((l) => [l.knee, l.ankle])];
  return joints.map((j) => new Vector3().setFromMatrixPosition(j.matrixWorld));
}

const STEP = 0.01;
/** Metres in a hundredth of a beat. The fastest whip of a hand is about 0.15; more is a glitch. */
const SMOOTH = 0.17;
function biggestStep(director: Director, dancer: number, from: number, to: number): number {
  const p = newPlacement();
  let before = points(stand(director.place(dancer, from, p)));
  let biggest = 0;
  for (let beat = from + STEP; beat <= to; beat += STEP) {
    const now = points(stand(director.place(dancer, beat, p)));
    now.forEach((q, i) => (biggest = Math.max(biggest, q.distanceTo(before[i]))));
    before = now;
  }
  return biggest;
}

/** The furthest a foot flat on the floor travels in a fiftieth of a beat, in metres. */
function slide(director: Director, from: number, to: number): number {
  let furthest = 0;
  let before: Vector3[] | undefined;
  for (let beat = from; beat <= to; beat += 0.02) {
    const s = stand(director.place(0, beat, newPlacement()));
    const now = s.legs.flatMap(({ ankle }) => [BODY.toe, -BODY.heel].map((z) => new Vector3(0, -BODY.ankle, z).applyMatrix4(ankle.matrixWorld)));
    for (const foot of [0, 2]) {
      const flat = [foot, foot + 1].every((i) => now[i].y < 0.006 && before && before[i].y < 0.006);
      if (flat) furthest = Math.max(furthest, Math.hypot(now[foot].x - before![foot].x, now[foot].z - before![foot].z));
    }
    before = now;
  }
  return furthest;
}
const PLANTED = 0.02;

describe('the list of moves', () => {
  it('has ten of each type of trick, covering difficulty 1 to 10', () => {
    for (const type of TRICK_TYPES) {
      const difficulties = MOVES.filter((m) => m.type === type).map((m) => m.difficulty);
      expect(difficulties.sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    }
    expect(new Set(MOVES.map((m) => m.id)).size).toBe(40);
    expect(new Set(MOVES.map((m) => m.name)).size).toBe(40);
  });

  it('has ten easy steps', () => {
    expect(MOVES.filter((m) => m.type === 'step').map((m) => m.difficulty).sort()).toEqual([1, 1, 1, 2, 2, 2, 2, 3, 3, 3]);
  });

  // Recorded from the game as it was before steps were added.
  it.each(Object.entries(tricks))('has left %s exactly as it was', (id, before) => {
    const move = getMove(id);
    const clip = getClip(id);
    const { motion, ...facts } = before;
    expect({
      name: move.name, type: move.type, difficulty: move.difficulty, points: movePoints(move.difficulty), beats: move.beats, description: move.description,
      crux: clip.crux, accent: clip.accent, onset: clip.onset, travel: clip.travel, rotation: clip.rotation,
    }).toEqual(facts);
    const s = newSample();
    const sums = motion.map(() => 0);
    for (let i = 0; i <= move.beats * 12; i++) {
      clip.sample(i / 12, i % 2 === 1, s);
      [...s.pose, s.yaw, s.go, s.airborne ? s.airHeight : 0, s.airborne ? 1 : 0].forEach((v, k) => (sums[k] += v * (1 + (i % 7))));
    }
    sums.forEach((sum, k) => expect(sum, `channel ${k}`).toBeCloseTo(motion[k], 3));
  });

  it('uses no em dashes', () => {
    for (const m of MOVES) expect(m.name + m.description).not.toContain('\u2014');
  });
});

describe.each(MOVES.map((m) => [m.name, m] as const))('%s', (_name, move) => {
  const clip = getClip(move.id);
  const sample = newSample();
  const director = new Director([{ clip }], [{ x: 0, z: 0 }]);
  const placement = newPlacement();
  const frames = Array.from({ length: move.beats * 40 + 1 }, (_, i) => i / 40);

  it('has keyframes in order, inside the move', () => {
    const times = [0, ...move.animation.keys.map((k) => k.at), move.beats];
    for (let i = 1; i < times.length; i++) expect(times[i]).toBeGreaterThan(times[i - 1]);
    expect(clip.crux).toBeGreaterThan(0);
    expect(clip.crux).toBeLessThan(move.beats);
  });

  it('starts and ends in the neutral pose, facing front', () => {
    const neutral = flatten(NEUTRAL);
    for (const beat of [0, move.beats]) {
      clip.sample(beat, false, sample);
      for (let i = 0; i < POSE_SIZE; i++) expect(sample.pose[i]).toBeCloseTo(neutral[i], 5);
      expect(Math.abs(sample.yaw % 360)).toBeCloseTo(0, 5);
    }
  });

  it('keeps feet and hands out of the floor, and touches it except when jumping', () => {
    for (const beat of frames) {
      const s = stand(director.place(0, COUNT_IN + beat, placement));
      const low = lowest(s);
      expect(low, `beat ${beat}`).toBeGreaterThan(-0.002);
      clip.sample(beat, false, sample);
      if (!sample.airborne) expect(low, `beat ${beat}`).toBeLessThan(0.002);
      for (const arm of s.arms) expect(v.set(0, -0.09, 0).applyMatrix4(arm.wrist.matrixWorld).y, `hand at beat ${beat}`).toBeGreaterThan(0);
    }
  });

  it('moves smoothly', () => {
    expect(biggestStep(director, 0, COUNT_IN, COUNT_IN + move.beats)).toBeLessThan(SMOOTH);
  });

  it('lands or comes to rest exactly on a beat', () => {
    expect(clip.accent % 1).toBe(0);
    for (const hop of clip.hops) expect(hop.to % 1).toBe(0);
    if (!clip.hops.length && move.type !== 'step') {
      clip.sample(clip.accent, false, sample);
      expect(Math.abs(sample.yaw % 360)).toBeCloseTo(0, 3);
    }
  });

  it(`behaves like a ${move.type}`, () => {
    let turned = 0;
    for (const beat of frames) {
      clip.sample(beat, false, sample);
      turned = Math.max(turned, Math.abs(sample.yaw));
    }
    if (move.type === 'turn') {
      expect(turned).toBeGreaterThanOrEqual(360);
      expect(clip.hops).toHaveLength(0);
    } else if (move.type === 'step') {
      expect(clip.hops).toHaveLength(0);
      expect(turned).toBeLessThan(90);
      expect(slide(director, COUNT_IN, COUNT_IN + move.beats)).toBeLessThan(PLANTED);
    } else {
      expect(clip.hops.length).toBeGreaterThan(0);
    }
    if (move.type === 'leap') expect(clip.travel).toBeGreaterThan(1);
    if (move.type === 'jump') expect(clip.travel).toBe(0);
  });
});

it('gives every move its own shape', () => {
  // Compare where the limbs are through each move, relative to the body.
  const signature = (id: string) => {
    const clip = getClip(id);
    const director = new Director([{ clip }], [{ x: 0, z: 0 }]);
    const p = newPlacement();
    return Array.from({ length: 21 }, (_, i) => {
      director.place(0, COUNT_IN + (clip.beats * i) / 20, p);
      return points(stand(p)).map((q) => q.sub(v.set(p.x, 0, p.z)).clone());
    }).flat();
  };
  const all = MOVES.map((m) => ({ id: m.id, points: signature(m.id) }));
  for (const a of all) {
    for (const b of all) {
      if (a.id >= b.id) continue;
      const mean = a.points.reduce((sum, p, i) => sum + p.distanceTo(b.points[i]), 0) / a.points.length;
      expect(mean, `${a.id} against ${b.id}`).toBeGreaterThan(0.05);
    }
  }
});

describe('the endings', () => {
  const alone = (id: string) => new Director([], [{ x: 0, z: 0 }], { clip: getEndingClip(id) });
  const held = (id: string) => points(stand(alone(id).place(0, COUNT_IN + ENDING_HIT + 1, newPlacement())));

  it('has five, one of them the default', () => {
    expect(ENDINGS).toHaveLength(5);
    expect(new Set(ENDINGS.map((e) => e.name)).size).toBe(5);
    expect(ENDINGS.map((e) => e.id)).toContain(DEFAULT_ENDING);
    for (const e of ENDINGS) expect(e.name + e.description).not.toContain('\u2014');
  });

  it.each(ENDINGS.map((e) => e.id))('%s: arrives on the last chord and stays put', (id) => {
    const director = alone(id);
    const at = (beat: number) => points(stand(director.place(0, COUNT_IN + beat, newPlacement())));
    const pose = held(id);
    const off = (beat: number) => Math.max(...at(beat).map((p, i) => p.distanceTo(pose[i])));
    expect(director.hitBeat).toBe(COUNT_IN + ENDING_HIT);
    expect(off(ENDING_HIT - 0.4), 'still moving just before').toBeGreaterThan(0.3);
    for (let beat = ENDING_HIT; beat <= ENDING_HIT + ENDING_HOLD + 2; beat += 0.1) expect(off(beat), `beat ${beat}`).toBeLessThan(0.02);
  });

  it.each(ENDINGS.map((e) => e.id))('%s: stays on the floor, moves smoothly and does not drag its feet', (id) => {
    const director = alone(id);
    for (let beat = COUNT_IN; beat < director.totalBeats; beat += 0.025) {
      const low = lowest(stand(director.place(0, beat, newPlacement())));
      expect(low, `beat ${beat}`).toBeGreaterThan(-0.002);
      expect(low, `beat ${beat}`).toBeLessThan(0.002);
    }
    expect(biggestStep(director, 0, COUNT_IN, director.totalBeats)).toBeLessThan(SMOOTH);
    expect(slide(director, COUNT_IN, director.totalBeats)).toBeLessThan(PLANTED);
  });

  it('gives each its own silhouette', () => {
    for (const a of ENDINGS) {
      for (const b of ENDINGS) {
        if (a.id >= b.id) continue;
        const [p, q] = [held(a.id), held(b.id)];
        expect(p.reduce((sum, x, i) => sum + x.distanceTo(q[i]), 0) / p.length, `${a.id} against ${b.id}`).toBeGreaterThan(0.2);
      }
    }
  });
});

describe('spotting', () => {
  it('faces front for as long as the neck allows', () => {
    expect(spotting(50)).toBe(-50);
    expect(spotting(-50)).toBe(50);
    expect(spotting(330)).toBe(30);
    for (let a = -1080; a <= 1080; a += 5) expect(Math.abs(spotting(a))).toBeLessThanOrEqual(70.001);
  });
});

describe('clean dancing', () => {
  // Recorded from the game as it was before mistakes began inside the move.
  const recorded = clean as Record<string, number[]>;
  const matches = (key: string, director: Director, dancer: number, from: number, to: number) => {
    const p = newPlacement();
    const sums = recorded[key].map(() => 0);
    for (let i = 0; from + i / 10 <= to; i++) {
      director.place(dancer, from + i / 10, p);
      [...p.pose, p.x, p.y, p.z, p.yaw].forEach((v, k) => (sums[k] += v * (1 + (i % 7))));
    }
    sums.forEach((sum, k) => expect(sum, `${key}, channel ${k}`).toBeCloseTo(recorded[key][k], 3));
  };

  it('looks exactly as it did, move by move', () => {
    for (const m of MOVES) matches(m.id, new Director([{ clip: getClip(m.id), outcomes: ['clean'] }], [{ x: 0, z: 0 }]), 0, COUNT_IN, COUNT_IN + m.beats - 0.05);
  });

  it('looks exactly as it did in whole routines, whoever else goes wrong', () => {
    for (let r = 0; r < 5; r++) {
      for (let dancer = 0; dancer < 4; dancer++) {
        const steps = MOVES.slice(r * 8, r * 8 + 8).map((m, k) => ({
          clip: getClip(m.id),
          outcomes: FORMATION.map((_, d): Outcome => (d === dancer ? 'clean' : OUTCOMES[(d + k) % 4])),
          timing: FORMATION.map((_, d) => ((d * 7 + k * 5) % 9) / 10 - 0.4),
        }));
        const director = new Director(steps, FORMATION, { clip: getEndingClip(ENDINGS[r].id), timing: [0.3, -0.3, 0.1, 0] }, r);
        matches(`routine ${r + 1} dancer ${dancer + 1}`, director, dancer, 0, director.totalBeats);
      }
    }
  });
});

describe.each(MOVES.map((m) => [m.name, m] as const))('%s going wrong', (_name, move) => {
  const clip = getClip(move.id);
  const next = getClip('soutenu');
  const spot = [{ x: 0, z: 0 }];
  const SEEDS = [1, 2, 3];
  const solo = (outcome: Outcome, seed = 1) => new Director([{ clip, outcomes: [outcome] }, { clip: next }], spot, undefined, seed);
  const crux = COUNT_IN + clip.crux;
  const body = (director: Director, beat: number) => {
    const p = director.place(0, beat, newPlacement());
    return { p, joints: points(stand(p)), low: lowest(skeleton) };
  };
  const apart = (a: Vector3[], b: Vector3[]) => a.reduce((sum, q, i) => sum + q.distanceTo(b[i]), 0) / a.length;
  const right = solo('clean');

  it('is spoiled before the mistake shows, and worse for a worse mistake', () => {
    const spoiled = (['wobble', 'stumble', 'fall'] as const).map((outcome) => {
      let sum = 0;
      for (const seed of SEEDS) for (const before of [0.45, 0.3, 0.15]) sum += apart(body(solo(outcome, seed), crux - before).joints, body(right, crux - before).joints) / 9;
      return sum;
    });
    expect(spoiled[0]).toBeGreaterThan(0.03);
    expect(spoiled[1]).toBeGreaterThan(0.09);
    expect(spoiled[1]).toBeGreaterThan(spoiled[0]);
    expect(spoiled[2]).toBeGreaterThan(0.12);
    expect(spoiled[2]).toBeGreaterThan(spoiled[0] * 1.5);
  });

  it.each(['stumble', 'fall'] as const)('never gets as high, as open or as far round in a %s, or back to a clean pose on the way', (outcome) => {
    const hop = clip.hops.at(-1);
    const measure = (director: Director, to: number) => {
      const best = { height: 0, open: 0, turned: 0 };
      for (let beat = hop ? COUNT_IN + hop.from : COUNT_IN; beat <= to; beat += 0.02) {
        const { p, joints, low } = body(director, beat);
        best.height = Math.max(best.height, low);
        best.open = Math.max(best.open, joints[8].distanceTo(joints[10]));
        best.turned = Math.max(best.turned, Math.abs(p.yaw));
      }
      return best;
    };
    const peak = measure(right, COUNT_IN + clip.accent);
    for (const seed of SEEDS) {
      const director = solo(outcome, seed);
      const got = measure(director, crux);
      if (hop) expect(got.height).toBeLessThan(peak.height * 0.75);
      if (hop && peak.open > 1.2) expect(got.open).toBeLessThan(peak.open * 0.95);
      if (clip.rotation) expect(got.turned).toBeLessThan(peak.turned * 0.9);
      for (let beat = crux - 0.2; beat < crux + 0.8; beat += 0.1) {
        expect(apart(body(director, beat).joints, body(right, beat).joints), `beat ${beat - COUNT_IN}`).toBeGreaterThan(0.08);
      }
    }
  });

  it.each(['wobble', 'stumble', 'fall'] as const)('has no jerks, feet through the floor or bouncing up in a %s', (outcome) => {
    for (const seed of SEEDS) {
      const director = solo(outcome, seed);
      expect(biggestStep(director, 0, COUNT_IN, director.totalBeats)).toBeLessThan(0.12);
      let lowestHips = Infinity;
      for (let beat = COUNT_IN; beat < director.totalBeats; beat += 0.05) {
        const { p, low } = body(director, beat);
        expect(low, `beat ${beat - COUNT_IN}`).toBeGreaterThan(-0.002);
        if (outcome !== 'fall' || beat < crux || beat > crux + 0.9) continue;
        lowestHips = Math.min(lowestHips, p.y);
        expect(p.y - lowestHips, `hips rising at beat ${beat - COUNT_IN}`).toBeLessThan(0.1);
      }
    }
  });

  it('starts clean, and is back on the spot and facing front for the next move', () => {
    for (const outcome of ['wobble', 'stumble', 'fall'] as const) {
      const director = solo(outcome);
      for (const beat of [COUNT_IN + 0.5, COUNT_IN + 1, COUNT_IN + clip.beats + 1.7, director.totalBeats - 0.5]) {
        const [a, b] = [body(director, beat), body(right, beat)];
        expect(apart(a.joints, b.joints), `${outcome} at beat ${beat - COUNT_IN}`).toBeLessThan(1e-6);
      }
    }
  });
});

it('gives two dancers who miss the same move different mistakes', () => {
  for (const move of MOVES) {
    for (const outcome of ['wobble', 'stumble', 'fall'] as const) {
      const clip = getClip(move.id);
      const director = new Director([{ clip, outcomes: FORMATION.map(() => outcome) }], FORMATION.map(() => ({ x: 0, z: 0 })), undefined, 4);
      const bodies = FORMATION.map((_, d) => points(stand(director.place(d, director.cruxBeat(0) + 0.3, newPlacement()))));
      bodies.forEach((a, i) => bodies.slice(0, i).forEach((b) => expect(Math.max(...a.map((q, k) => q.distanceTo(b[k]))), `${move.id} ${outcome}`).toBeGreaterThan(0.02)));
    }
  }
});

describe('a full performance', () => {
  const perform = (seed: number, mistakes: boolean, timingLevel = 20) => {
    const rng = createRng(seed);
    const timingRng = createRng(seed + 1000);
    let late = FORMATION.map(() => 0);
    const pick = <T>(list: readonly T[]) => list[Math.floor(rng() * list.length)];
    // The longest routine allowed, with the two extra steps put anywhere.
    const moves = Array.from({ length: OPEN_PLACES }, () => pick(MOVES));
    for (let i = 0; i < STEP_PLACES; i++) moves.splice(Math.floor(rng() * (moves.length + 1)), 0, pick(MOVES.filter((m) => m.type === 'step')));
    const steps = moves.map((move) => ({
      clip: getClip(move.id),
      outcomes: FORMATION.map((): Outcome => (mistakes ? pick(OUTCOMES) : 'clean')),
      timing: (late = late.map((l) => rollTiming(timingLevel, l, timingRng))),
    }));
    const ending = getEndingClip(ENDINGS[seed % ENDINGS.length].id);
    return new Director(steps, FORMATION, { clip: ending, timing: late.map((l) => rollTiming(timingLevel, l, timingRng)) }, seed);
  };

  it.each([
    [false, 20],
    [true, 20],
    [false, 1],
    [true, 1],
  ])('keeps dancers apart, on the floor and on the stage (mistakes: %s, timing level %i)', (mistakes, level) => {
    let closest = Infinity;
    for (let seed = 0; seed < 40; seed++) {
      const director = perform(seed, mistakes, level);
      for (let beat = 0; beat <= director.totalBeats; beat += 0.1) {
        const bodies = FORMATION.map((_, i) => {
          const p = director.place(i, beat, newPlacement());
          const s = stand(p);
          expect(lowest(s), `seed ${seed} beat ${beat}`).toBeGreaterThan(-0.002);
          expect(Math.abs(p.x)).toBeLessThan(5.6);
          return points(s);
        });
        bodies.forEach((body, i) => {
          for (let j = 0; j < i; j++) for (const a of body) for (const b of bodies[j]) closest = Math.min(closest, a.distanceTo(b));
        });
      }
    }
    console.info(`closest two dancers came (${mistakes ? 'mistakes' : 'clean'}, timing level ${level}): ${closest.toFixed(2)} m`);
    expect(closest).toBeGreaterThan(0.2);
  });

  it.each([1, 20])('has no glitches where moves, mistakes and timing overlap (timing level %i)', (level) => {
    for (let seed = 0; seed < 12; seed++) {
      const director = perform(seed, true, level);
      expect(biggestStep(director, seed % 4, 0, director.totalBeats), `seed ${seed}`).toBeLessThan(SMOOTH);
    }
  });

  it.each(MOVES.map((m) => m.id))('gets up from a fall in %s without snapping round', (id) => {
    for (const next of ['chaines', 'grand-jete']) {
      const director = new Director([{ clip: getClip(id), outcomes: ['fall'] }, { clip: getClip(next), outcomes: ['clean'] }], [{ x: 0, z: 0 }]);
      expect(biggestStep(director, 0, COUNT_IN, director.endStart), next).toBeLessThan(SMOOTH);
    }
  });

  it('lets nobody drift: every landing, the ending included, is as late as judged', () => {
    for (let seed = 0; seed < 20; seed++) {
      const director = perform(seed, false, 1);
      director.segments.forEach((s, i) => {
        FORMATION.forEach((_, d) => {
          const landing = s.start + s.clip.accent;
          expect(director.ownBeat(d, landing + s.timing![d])).toBeCloseTo(landing, 6);
        });
        expect(director.judgedBeat(i)).toBeGreaterThanOrEqual(s.start + s.clip.accent);
      });
      const last = Math.max(...FORMATION.map((_, d) => {
        // Search for the beat of the music at which this dancer hits the pose.
        let [lo, hi] = [director.endStart, director.totalBeats];
        for (let i = 0; i < 50; i++) director.ownBeat(d, (lo + hi) / 2) < director.hitBeat ? (lo = (lo + hi) / 2) : (hi = (lo + hi) / 2);
        const late = lo - director.hitBeat;
        expect(late).toBeCloseTo(director.endingTiming[d], 6);
        return late;
      }));
      expect(director.endingJudged).toBeGreaterThanOrEqual(director.hitBeat + last - 1e-6);
    }
  });

  it('never makes a dancer go backwards or race to catch up', () => {
    let slowest = Infinity;
    let fastest = 0;
    for (let seed = 0; seed < 40; seed++) {
      const director = perform(seed, false, 1);
      for (let d = 0; d < 4; d++) {
        for (let beat = 0; beat < director.totalBeats; beat += 0.05) {
          const speed = (director.ownBeat(d, beat + 0.05) - director.ownBeat(d, beat)) / 0.05;
          slowest = Math.min(slowest, speed);
          fastest = Math.max(fastest, speed);
        }
      }
    }
    console.info(`beginners' speed stays between ${slowest.toFixed(2)} and ${fastest.toFixed(2)} of normal`);
    expect(slowest).toBeGreaterThan(0.45);
    expect(fastest).toBeLessThan(1.9);
  });

  it('makes mistakes visible', () => {
    const clip = getClip('pirouette');
    for (const outcome of ['wobble', 'stumble', 'fall'] as const) {
      const clean = new Director([{ clip }], [{ x: 0, z: 0 }]);
      const missed = new Director([{ clip, outcomes: [outcome] }], [{ x: 0, z: 0 }]);
      let biggest = 0;
      for (let beat = 0; beat < 3; beat += 0.1) {
        const at = missed.cruxBeat(0) + beat;
        const a = points(stand(clean.place(0, at, newPlacement())));
        const b = points(stand(missed.place(0, at, newPlacement())));
        a.forEach((p, i) => (biggest = Math.max(biggest, p.distanceTo(b[i]))));
      }
      expect(biggest, outcome).toBeGreaterThan(0.35);
    }
  });
});

describe('a confused dancer', () => {
  const late = 0.9;
  const ALONE = [{ x: 0, z: 0 }];
  /** One dancer who does not know the first move, then knows the second. */
  const lost = (id: string, outcome: Outcome = 'clean', spots: readonly Spot[] = ALONE) =>
    new Director(
      [
        { clip: getClip(id), outcomes: spots.map((_, i) => (i ? 'clean' : outcome)), timing: spots.map((_, i) => (i ? 0 : late)), confused: spots.map((_, i) => !i) },
        { clip: getClip('soutenu'), timing: spots.map(() => 0), confused: spots.map(() => false) },
      ],
      spots,
      { clip: getEndingClip(DEFAULT_ENDING), timing: spots.map((_, i) => (i ? 0 : late)), confused: spots.map((_, i) => !i) },
    );
  const apart = (a: Vector3[], b: Vector3[]) => Math.max(...a.map((p, i) => p.distanceTo(b[i])));

  it.each(MOVES.map((m) => m.id))('is smooth, on the floor and never runs backwards in %s', (id) => {
    for (const outcome of OUTCOMES) {
      const director = lost(id, outcome);
      expect(biggestStep(director, 0, 0, director.totalBeats), outcome).toBeLessThan(0.19);
      for (let beat = 0; beat < director.totalBeats; beat += 0.05) {
        expect(lowest(stand(director.place(0, beat, newPlacement()))), `${outcome} beat ${beat}`).toBeGreaterThan(-0.002);
        const speed = (director.ownBeat(0, beat + 0.05) - director.ownBeat(0, beat)) / 0.05;
        expect(speed).toBeGreaterThan(-1e-6);
        expect(speed).toBeLessThan(2.4);
      }
    }
  });

  it.each(['pirouette', 'grand-jete', 'saute', 'charleston'])('stops and scratches their head before %s, unlike someone who is only late', (id) => {
    const start = COUNT_IN;
    const confused = lost(id);
    const behind = new Director([{ clip: getClip(id), timing: [0.5] }], ALONE);
    // Stands still on their own clock while the music goes on.
    expect(confused.ownBeat(0, start + 0.85) - confused.ownBeat(0, start + 0.55)).toBeLessThan(0.01);
    const at = (d: Director) => points(stand(d.place(0, start + 0.65, newPlacement())));
    expect(apart(at(confused), at(behind))).toBeGreaterThan(0.35);
    const body = stand(confused.place(0, start + 0.65, newPlacement()));
    const heights = body.arms.map((a) => new Vector3().setFromMatrixPosition(a.wrist.matrixWorld).y);
    const neck = new Vector3().setFromMatrixPosition(body.neck.matrixWorld).y;
    expect(Math.max(...heights)).toBeGreaterThan(neck);
    expect(Math.min(...heights)).toBeLessThan(neck);
    expect(confused.isConfused(0, start + 0.65)).toBe(true);
    expect(confused.isConfused(0, confused.segments[1].start + 1.5)).toBe(false);
    expect(behind.isConfused(0, start + 0.65)).toBe(false);
  });

  it.each(ENDINGS.map((e) => e.id))('reaches %s late, and holds it', (id) => {
    const director = new Director([{ clip: getClip('saute') }], ALONE, { clip: getEndingClip(id), timing: [late], confused: [true] });
    expect(biggestStep(director, 0, 0, director.totalBeats)).toBeLessThan(SMOOTH);
    expect(director.ownBeat(0, director.hitBeat + late)).toBeCloseTo(director.hitBeat, 6);
    expect(director.isConfused(0, director.endStart + 0.6)).toBe(true);
  });

  it('looks to the nearest who knows the move, or about them when alone', () => {
    const three = [{ x: -3, z: 0 }, { x: 0, z: 0 }, { x: 3, z: 0 }];
    expect(whereToLook(three, 1, [false, true, true])).toBe(-90);
    expect(whereToLook(three, 1, [true, true, false])).toBe(90);
    expect(whereToLook(three, 0, [true, true, false])).toBe(90);
    expect(whereToLook(three, 0, [true, true, true])).toBe(90);
    expect(whereToLook(ALONE, 0, [true])).toBeNull();
  });

  it('never changes how the others dance', () => {
    const spots = formation(3);
    const usual = new Director([{ clip: getClip('pirouette') }, { clip: getClip('soutenu') }], spots, { clip: getEndingClip(DEFAULT_ENDING) });
    const now = lost('pirouette', 'stumble', spots);
    for (let beat = 0; beat < usual.totalBeats; beat += 0.25) for (const d of [1, 2]) expect(now.place(d, beat, newPlacement())).toEqual(usual.place(d, beat, newPlacement()));
  });

  it.each([2, 4, 7, 10, 11, 13, 15])('never bumps into the rest of a group of %i, whoever is lost', (size) => {
    const spots = formation(size);
    let closest = Infinity;
    for (let seed = 0; seed < 6; seed++) {
      const rng = createRng(seed + size * 31);
      const pick = <T>(list: readonly T[]) => list[Math.floor(rng() * list.length)];
      // The whole group in half of them.
      const who = spots.map(() => seed % 2 === 0 || rng() < 0.4);
      const steps = Array.from({ length: 8 }, () => {
        const confused = who.map((w) => w && (seed % 2 === 0 || rng() < 0.7));
        return { clip: getClip(pick(MOVES).id), outcomes: spots.map(() => pick(OUTCOMES)), confused, timing: confused.map((c) => (c ? 0.8 + 0.15 * rng() : (rng() - 0.5) * 0.8)) };
      });
      const director = new Director(steps, spots, { clip: getEndingClip(ENDINGS[seed % ENDINGS.length].id), timing: who.map((w) => (w ? late : 0)), confused: who }, seed);
      const out = newPlacement();
      for (let beat = 0; beat <= director.totalBeats; beat += 0.2) {
        const bodies = spots.map((_, i) => ({ points: points(stand(director.place(i, beat, out))), x: out.x, z: out.z }));
        bodies.forEach((a, i) => bodies.slice(0, i).forEach((b) => {
          if (Math.hypot(a.x - b.x, a.z - b.z) > 2.4) return;
          for (const p of a.points) for (const q of b.points) closest = Math.min(closest, p.distanceTo(q));
        }));
      }
    }
    expect(closest).toBeGreaterThan(0.2);
  });
});

it('sorts every formation into rows, front first and left to right', () => {
  expect(rows(formation(1))).toEqual([[0]]);
  expect(rows(formation(4))).toEqual([[0, 2], [1, 3]]);
  expect(rows(formation(10))).toEqual([[0, 3, 6, 9], [1, 4, 7], [2, 5, 8]]);
  expect(rows(formation(15))).toEqual([[0, 4, 8, 12], [1, 5, 9, 13], [2, 6, 10, 14], [3, 7, 11]]);
  for (let size = 1; size <= 15; size++) expect(rows(formation(size)).flat().sort((a, b) => a - b)).toEqual(formation(size).map((_, i) => i));
});

describe.each([1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15])('a team of %i', (size) => {
  const spots = formation(size);

  it('stands in a tidy, centred formation with nobody hidden behind another', () => {
    expect(spots).toHaveLength(size);
    expect(Math.abs(spots.reduce((sum, s) => sum + s.x, 0) / size)).toBeLessThan(0.05);
    /** How far across the picture they appear, from a camera 15 metres away. */
    const seen = (s: { x: number; z: number }) => (s.x * 15) / (15 - s.z);
    expect(reach(spots)).toBeLessThan(size > 10 ? 6.5 : 4.5);
    spots.forEach((a, i) => spots.slice(0, i).forEach((b) => {
      // A body is about 0.3 metres wide.
      expect(Math.abs(seen(a) - seen(b))).toBeGreaterThan(0.5);
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(1.7);
      if (a.z === b.z) expect(Math.abs(a.x - b.x)).toBeGreaterThan(2.7);
    }));
  });

  it('never bumps into itself or leaves the stage, even as beginners making every mistake', () => {
    let closest = Infinity;
    let widest = 0;
    for (let seed = 0; seed < 5; seed++) {
      const rng = createRng(seed + size * 100);
      const pick = <T>(list: readonly T[]) => list[Math.floor(rng() * list.length)];
      let late = spots.map(() => 0);
      const roll = () => (late = late.map((l) => rollTiming(1, l, rng)));
      const steps = Array.from({ length: 10 }, () => ({ clip: getClip(pick(MOVES).id), outcomes: spots.map(() => pick(OUTCOMES)), timing: roll() }));
      const director = new Director(steps, spots, { clip: getEndingClip(ENDINGS[seed].id), timing: roll() }, seed);
      const out = newPlacement();
      for (let beat = 0; beat <= director.totalBeats; beat += 0.2) {
        const bodies = spots.map((_, i) => {
          const body = stand(director.place(i, beat, out));
          expect(lowest(body)).toBeGreaterThan(-0.002);
          widest = Math.max(widest, Math.abs(out.x));
          return { x: out.x, z: out.z, points: points(body) };
        });
        bodies.forEach((a, i) => bodies.slice(0, i).forEach((b) => {
          if (Math.hypot(a.x - b.x, a.z - b.z) > 2.4) return;
          for (const p of a.points) for (const q of b.points) closest = Math.min(closest, p.distanceTo(q));
        }));
      }
    }
    expect(closest).toBeGreaterThan(0.2);
    expect(widest).toBeLessThan(reach(spots) + 3.6);
  });
});
