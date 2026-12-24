import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/rng';
import { rollTiming } from '../src/core/timing';
import { MAX_ROUTINE } from '../src/core/routine';
import { MOVE_TYPES, OUTCOMES, type Outcome } from '../src/core/types';
import { getClip, MOVES } from '../src/data/moves';
import { newSample, spotting } from '../src/dance/clip';
import { COUNT_IN, Director, FORMATION, newPlacement, type Placement } from '../src/dance/director';
import { flatten, POSE_SIZE } from '../src/dance/pose';
import { NEUTRAL } from '../src/dance/poses';
import { Skeleton } from '../src/dance/skeleton';

const skeleton = new Skeleton();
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

describe('the list of moves', () => {
  it('has ten of each type, covering difficulty 1 to 10', () => {
    for (const type of MOVE_TYPES) {
      const difficulties = MOVES.filter((m) => m.type === type).map((m) => m.difficulty);
      expect(difficulties.sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    }
    expect(new Set(MOVES.map((m) => m.id)).size).toBe(30);
    expect(new Set(MOVES.map((m) => m.name)).size).toBe(30);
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
    if (!clip.hops.length) {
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

describe('spotting', () => {
  it('faces front for as long as the neck allows', () => {
    expect(spotting(50)).toBe(-50);
    expect(spotting(-50)).toBe(50);
    expect(spotting(330)).toBe(30);
    for (let a = -1080; a <= 1080; a += 5) expect(Math.abs(spotting(a))).toBeLessThanOrEqual(70.001);
  });
});

describe('a full performance', () => {
  const perform = (seed: number, mistakes: boolean, timingLevel = 20) => {
    const rng = createRng(seed);
    const timingRng = createRng(seed + 1000);
    let late = FORMATION.map(() => 0);
    const pick = <T>(list: readonly T[]) => list[Math.floor(rng() * list.length)];
    const steps = Array.from({ length: MAX_ROUTINE }, () => ({
      clip: getClip(pick(MOVES).id),
      outcomes: FORMATION.map((): Outcome => (mistakes ? pick(OUTCOMES) : 'clean')),
      timing: (late = late.map((l) => rollTiming(timingLevel, l, timingRng))),
    }));
    return new Director(steps);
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
      expect(biggestStep(director, 0, COUNT_IN, director.bowStart), next).toBeLessThan(SMOOTH);
    }
  });

  it('lets nobody drift: every landing is as late as judged, and all bow together', () => {
    for (let seed = 0; seed < 20; seed++) {
      const director = perform(seed, false, 1);
      director.segments.forEach((s, i) => {
        FORMATION.forEach((_, d) => {
          const landing = s.start + s.clip.accent;
          expect(director.ownBeat(d, landing + s.timing![d])).toBeCloseTo(landing, 6);
        });
        expect(director.judgedBeat(i)).toBeGreaterThanOrEqual(s.start + s.clip.accent);
      });
      FORMATION.forEach((_, d) => expect(director.ownBeat(d, director.bowStart + 1.5)).toBeCloseTo(director.bowStart + 1.5, 6));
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
