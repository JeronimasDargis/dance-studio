import { describe, expect, it } from 'vitest';
import { MAX_ROUTINE, OPEN_PLACES } from '../src/core/routine';
import { getClip, MOVES } from '../src/data/moves';
import { COUNT_IN, Director } from '../src/dance/director';
import { ENDING_HIT, ENDINGS, getEndingClip } from '../src/data/endings';
import { follow } from '../src/music/clock';
import { synthesise } from '../src/music/instruments';
import { LATE } from '../src/music/hipHop';
import { SWING } from '../src/music/jazz';
import { arrange, BEATS_PER_BAR, RESOLVE, type Instrument, type Note, type Track } from '../src/music/score';
import { getTrack, TRACKS } from '../src/music/tracks';

const key = ({ beat, ...rest }: Note, shift: number) => JSON.stringify({ at: (beat - shift).toFixed(6), ...rest });

/** What is specific to each track: the instrument on every beat, the off-beats it may use, and its home note. */
const TRAITS: Record<string, { pulse: Instrument; parts: number[]; home: number }> = {
  jazz: { pulse: 'bass', parts: [SWING], home: 5 },
  pop: { pulse: 'kick', parts: [0.25, 0.5, 0.75], home: 2 },
  classical: { pulse: 'pizzicato', parts: [0.25, 0.5, 0.75], home: 9 },
  disco: { pulse: 'kick', parts: [0.25, 0.5, 0.75], home: 4 },
  salsa: { pulse: 'cowbell', parts: [0.25, 0.5, 0.75], home: 0 },
  'hip-hop': { pulse: 'hat', parts: [LATE, 0.5, LATE + 0.5], home: 10 },
  tango: { pulse: 'staccato', parts: [0.25, 0.5, 0.75], home: 7 },
};

describe.each(TRACKS.map((t) => [t.name, t] as const))('%s', (_name, track) => {
  const { pulse, parts, home } = TRAITS[track.id];
  const loop = track.bars * BEATS_PER_BAR;
  const long = COUNT_IN + loop * 3;
  const tune = arrange(track, COUNT_IN, long);
  const between = (from: number, to: number) => tune.filter((n) => n.beat >= from && n.beat < to);
  const at = (notes: readonly Note[], beat: number) => notes.filter((n) => Math.abs(n.beat - beat) < 1e-6);

  it('is the same every time, in order, with sensible notes', () => {
    expect(arrange(track, COUNT_IN, long)).toEqual(tune);
    tune.forEach((n, i) => {
      expect(n.beat).toBeGreaterThanOrEqual(tune[Math.max(0, i - 1)].beat);
      expect(n.volume).toBeGreaterThan(0);
      expect(n.volume).toBeLessThanOrEqual(1.1);
      if (n.pitch !== undefined) expect(n.pitch).toBeGreaterThanOrEqual(28);
      if (n.pitch !== undefined) expect(n.pitch).toBeLessThanOrEqual(88);
      if (n.length !== undefined) expect(n.length).toBeGreaterThan(0);
    });
  });

  it('plays only on the beat or on its own off-beats', () => {
    for (const { beat } of tune) {
      const part = beat % 1;
      expect(Math.min(part, 1 - part, ...parts.map((p) => Math.abs(part - p))), `beat ${beat}`).toBeLessThan(1e-6);
    }
  });

  it('counts in with four sounds and nothing else', () => {
    const count = between(0, COUNT_IN);
    expect(count.map((n) => n.beat)).toEqual([0, 1, 2, 3]);
    expect(new Set(count.map((n) => n.instrument)).size).toBe(1);
  });

  it('repeats exactly, without a doubled note or a missing beat', () => {
    const first = between(COUNT_IN, COUNT_IN + loop).map((n) => key(n, COUNT_IN));
    const second = between(COUNT_IN + loop, COUNT_IN + 2 * loop).map((n) => key(n, COUNT_IN + loop));
    expect(second).toEqual(first);
    expect(new Set(first).size).toBe(first.length);
    for (let beat = COUNT_IN; beat <= long + RESOLVE; beat++) expect(at(tune, beat).some((n) => n.instrument === pulse), `beat ${beat}`).toBe(true);
  });

  it('has its pulse under the landing of every move', () => {
    for (const move of MOVES) {
      const director = new Director([{ clip: getClip(move.id) }, { clip: getClip(move.id) }]);
      const notes = arrange(track, COUNT_IN, director.endStart, track.bars / 2);
      for (const s of director.segments) expect(at(notes, s.start + s.clip.accent).map((n) => n.instrument), move.id).toContain(pulse);
    }
  });

  it('builds up to a home chord struck exactly as the ending is hit, and lets it ring', () => {
    expect(RESOLVE).toBe(ENDING_HIT);
    expect(tune.at(-1)!.beat).toBe(long + RESOLVE);
    const chord = at(tune, long + RESOLVE).filter((n) => n.pitch !== undefined);
    expect(chord.length).toBeGreaterThan(4);
    expect(Math.min(...chord.map((n) => n.pitch!)) % 12).toBe(home);
    for (const n of chord) expect(n.length).toBeGreaterThanOrEqual(4);
    // The bar before it grows towards the chord.
    const volume = (from: number, to: number) => between(long + from, long + to).reduce((sum, n) => sum + n.volume, 0);
    expect(volume(2, 4)).toBeGreaterThan(volume(0, 2) * 0.9);
    for (const e of ENDINGS) {
      const director = new Director([{ clip: getClip('saute') }], undefined, { clip: getEndingClip(e.id) });
      expect(arrange(track, COUNT_IN, director.endStart).at(-1)!.beat).toBe(director.hitBeat);
    }
  });

  it('fits the longest routines, from either half of the track', () => {
    const slow = MOVES.filter((m) => m.beats > 4).map((m) => m.id);
    expect(slow.length).toBeGreaterThan(0);
    for (const trick of ['saute', slow[0]]) {
      const routine = ['grapevine', ...Array<string>(OPEN_PLACES).fill(trick), 'grapevine'];
      expect(routine).toHaveLength(MAX_ROUTINE);
      const director = new Director(routine.map((id) => ({ clip: getClip(id) })), undefined, { clip: getEndingClip(ENDINGS[0].id) });
      for (const start of [0, track.bars / 2]) {
        const notes = arrange(track, COUNT_IN, director.endStart, start);
        for (const s of director.segments) expect(at(notes, s.start + s.clip.accent).map((n) => n.instrument)).toContain(pulse);
        expect(notes.at(-1)!.beat).toBe(director.hitBeat);
      }
    }
  });

  const sounds = [...new Set(tune.map((n) => `${n.instrument} ${n.pitch ?? ''}`.trim()))];
  it.each(sounds)('makes a sound for %s that is clean, audible and ends in silence', (name) => {
    const [instrument, pitch] = name.split(' ');
    const sound = synthesise(instrument as Instrument, pitch ? Number(pitch) : undefined);
    let peak = 0;
    for (const x of sound) peak = Math.max(peak, Number.isFinite(x) ? Math.abs(x) : Infinity);
    expect(peak).toBeGreaterThan(0.1);
    expect(peak).toBeLessThan(2.5);
    expect(Math.abs(sound[0])).toBeLessThan(0.02);
    expect(Math.abs(sound.at(-1)!)).toBeLessThan(0.001);
  });
});

it('walks the jazz bass smoothly from bar to bar', () => {
  const jazz = getTrack('jazz');
  const end = COUNT_IN + jazz.bars * BEATS_PER_BAR * 2;
  const bass = arrange(jazz, COUNT_IN, end).filter((n) => n.instrument === 'bass' && n.beat < end);
  bass.forEach((n, i) => {
    if (!i) return;
    expect(n.beat - bass[i - 1].beat).toBeCloseTo(1);
    // The last note of each bar steps into the next root.
    if ((n.beat - COUNT_IN) % BEATS_PER_BAR === 0) expect(Math.abs(n.pitch! - bass[i - 1].pitch!)).toBeLessThanOrEqual(2);
  });
});

it('gives each track its own tempo and instruments', () => {
  expect(new Set(TRACKS.map((t) => t.bpm)).size).toBe(TRACKS.length);
  const bands = TRACKS.map((t) => new Set(arrange(t, 0, t.bars * BEATS_PER_BAR).map((n) => n.instrument)));
  bands.forEach((band, i) => bands.slice(0, i).forEach((other) => expect([...band].filter((x) => other.has(x)).length).toBeLessThanOrEqual(1)));
});

describe('no two tracks are the same tune on different instruments', () => {
  const bars = (track: Track) => Array.from({ length: track.bars }, (_, bar) => {
    const notes: Note[] = [];
    track.bar((beat, instrument, volume, rest = {}) => notes.push({ beat, instrument, volume, ...rest }), bar);
    return notes;
  });
  /** Each bar's lowest note, counted up from the track's home note. */
  const harmony = (track: Track) => bars(track).map((notes) => (Math.min(...notes.map((n) => n.pitch ?? Infinity)) - TRAITS[track.id].home + 120) % 12);
  /** How much of the sound falls on each quarter of a beat, over the whole track. */
  const rhythm = (track: Track) => {
    const parts = Array<number>(16).fill(0);
    for (const n of bars(track).flat()) parts[Math.round(n.beat * 4) % 16] += n.volume;
    const size = Math.hypot(...parts);
    return parts.map((p) => p / size);
  };
  const pairs = TRACKS.flatMap((a, i) => TRACKS.slice(0, i).map((b) => [a.name, b.name, a, b] as const));
  it.each(pairs)('%s and %s', (_a, _b, a, b) => {
    const [one, other] = [harmony(a), harmony(b)];
    expect(one.filter((root, i) => root === other[i]).length).toBeLessThanOrEqual(8);
    const likeness = rhythm(a).reduce((sum, p, i) => sum + p * rhythm(b)[i], 0);
    expect(likeness).toBeLessThan(0.985);
  });
});

describe('following the music', () => {
  /** Plays 20 seconds of frames against an audio clock that ticks in steps and is `ahead` beats off to begin with. */
  const run = (frame: number, ahead: number) => {
    const beats = 112 / 60;
    let position = 0;
    let worst = 0;
    for (let t = frame; t < 20; t += frame) {
      const heard = Math.floor((t * beats + ahead) / 0.02) * 0.02;
      const next = follow(position, frame * beats, heard);
      expect(next).toBeGreaterThanOrEqual(position);
      position = next;
      if (t > 3) worst = Math.max(worst, Math.abs(position - (t * beats + ahead)));
    }
    return worst;
  };
  it.each([[1 / 60, 0], [1 / 120, 0.1], [1 / 30, -0.2], [1 / 60, 2]])('stays within a fortieth of a beat, frames of %d s, starting %d beats out', (frame, ahead) => {
    expect(run(frame, ahead)).toBeLessThan(0.025);
  });
  it('keeps its own time without sound', () => {
    expect(follow(3, 0.05, null)).toBeCloseTo(3.05);
  });
  it('waits rather than going backwards', () => {
    expect(follow(3, 0.01, 2)).toBe(3);
  });
});
