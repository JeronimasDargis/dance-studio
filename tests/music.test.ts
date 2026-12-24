import { describe, expect, it } from 'vitest';
import { MAX_ROUTINE, OPEN_PLACES } from '../src/core/routine';
import { getClip, MOVES } from '../src/data/moves';
import { COUNT_IN, Director } from '../src/dance/director';
import { ENDING_HIT, ENDINGS, getEndingClip } from '../src/data/endings';
import { arrange, RESOLVE, BEATS_PER_BAR, FORM, FORM_BEATS, SWING, type Instrument, type Note } from '../src/music/arrangement';
import { follow } from '../src/music/clock';
import { synthesise } from '../src/music/instruments';

const LONG = COUNT_IN + FORM_BEATS * 3;
const tune = arrange(COUNT_IN, LONG);
const between = (from: number, to: number) => tune.filter((n) => n.beat >= from && n.beat < to);
const key = ({ beat, ...rest }: Note, shift: number) => JSON.stringify({ at: (beat - shift).toFixed(6), ...rest });

describe('the arrangement', () => {
  it('is the same every time, in order, with sensible notes', () => {
    expect(arrange(COUNT_IN, LONG)).toEqual(tune);
    tune.forEach((n, i) => {
      expect(n.beat).toBeGreaterThanOrEqual(tune[Math.max(0, i - 1)].beat);
      expect(n.volume).toBeGreaterThan(0);
      expect(n.volume).toBeLessThanOrEqual(1.1);
      if (n.instrument === 'bass') expect(n.pitch).toBeGreaterThanOrEqual(28);
      if (n.instrument === 'bass') expect(n.pitch).toBeLessThanOrEqual(46);
    });
  });

  it('plays only on the beat or on the swung off-beat', () => {
    for (const { beat } of tune) {
      const part = beat % 1;
      expect(Math.min(part, 1 - part, Math.abs(part - SWING)), `beat ${beat}`).toBeLessThan(1e-6);
    }
  });

  it('counts in with four clicks and nothing else', () => {
    expect(between(0, COUNT_IN).map((n) => [n.beat, n.instrument])).toEqual([0, 1, 2, 3].map((b) => [b, 'stick']));
  });

  it('repeats exactly, and joins without a gap, a doubled note or a jump in the bass', () => {
    const first = between(COUNT_IN, COUNT_IN + FORM_BEATS).map((n) => key(n, COUNT_IN));
    const second = between(COUNT_IN + FORM_BEATS, COUNT_IN + 2 * FORM_BEATS).map((n) => key(n, COUNT_IN + FORM_BEATS));
    expect(second).toEqual(first);
    expect(new Set(first).size).toBe(first.length);
    const bass = tune.filter((n) => n.instrument === 'bass' && n.beat < LONG);
    bass.forEach((n, i) => {
      if (i) expect(n.beat - bass[i - 1].beat).toBeCloseTo(1);
      // The last note of each bar steps into the next root.
      if (i && (n.beat - COUNT_IN) % BEATS_PER_BAR === 0) expect(Math.abs(n.pitch! - bass[i - 1].pitch!)).toBeLessThanOrEqual(2);
    });
  });

  it('has a bass note and a ride cymbal under every landing', () => {
    for (const move of MOVES) {
      const director = new Director([{ clip: getClip(move.id) }, { clip: getClip(move.id) }]);
      const notes = arrange(COUNT_IN, director.endStart, FORM.length / 2);
      for (const s of director.segments) {
        const under = notes.filter((n) => Math.abs(n.beat - (s.start + s.clip.accent)) < 1e-6).map((n) => n.instrument);
        expect(under, move.id).toEqual(expect.arrayContaining<Instrument>(['bass', 'ride']));
      }
    }
  });

  it('builds up to a home chord struck exactly as the ending is hit, and lets it ring', () => {
    expect(RESOLVE).toBe(ENDING_HIT);
    const last = tune.at(-1)!;
    expect(last.beat).toBe(LONG + RESOLVE);
    const chord = tune.filter((n) => n.beat === last.beat);
    expect(chord.filter((n) => n.instrument === 'vibes').length).toBeGreaterThan(3);
    expect(chord.find((n) => n.instrument === 'bass')!.pitch! % 12).toBe(5); // F, the home key
    for (const n of chord) if (n.pitch) expect(n.length).toBeGreaterThanOrEqual(4);
    // No bar of silence before it.
    for (let beat = 0; beat < RESOLVE; beat++) expect(tune.some((n) => n.beat === LONG + beat && n.instrument === 'bass')).toBe(true);
    for (const e of ENDINGS) {
      const director = new Director([{ clip: getClip('saute') }], undefined, { clip: getEndingClip(e.id) });
      expect(arrange(COUNT_IN, director.endStart).at(-1)!.beat).toBe(director.hitBeat);
    }
  });

  it('fits the longest routines: a bass note under every landing, and one final chord on the ending', () => {
    const long = MOVES.filter((m) => m.beats > 4).map((m) => m.id);
    expect(long.length).toBeGreaterThan(0);
    for (const trick of ['saute', long[0]]) {
      const routine = ['grapevine', ...Array<string>(OPEN_PLACES).fill(trick), 'grapevine'];
      expect(routine).toHaveLength(MAX_ROUTINE);
      const director = new Director(routine.map((id) => ({ clip: getClip(id) })), undefined, { clip: getEndingClip(ENDINGS[0].id) });
      for (const start of [0, FORM.length / 2]) {
        const notes = arrange(COUNT_IN, director.endStart, start);
        const at = (beat: number) => notes.filter((n) => Math.abs(n.beat - beat) < 1e-6);
        for (const s of director.segments) expect(at(s.start + s.clip.accent).map((n) => n.instrument)).toContain('bass');
        expect(notes.at(-1)!.beat).toBe(director.hitBeat);
        expect(at(director.hitBeat).find((n) => n.instrument === 'bass')!.pitch! % 12).toBe(5);
      }
    }
  });
});

describe('the instruments', () => {
  const pitched = [...new Set(tune.filter((n) => n.pitch !== undefined).map((n) => `${n.instrument} ${n.pitch}`))];
  it.each(['ride', 'hat', 'brush', 'snare', 'stick', ...pitched])('makes a sound for %s that is clean, audible and ends in silence', (name) => {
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
