import { createRng } from '../core/rng';
import { BEATS_PER_BAR, RESOLVE, type Add, type Track } from './score';

/** Swung quavers: the off-beat comes two thirds of the way through. */
export const SWING = 2 / 3;

interface Chord {
  /** Bass notes to walk on: root, then the other chord notes. */
  root: number;
  tones: readonly number[];
  /** What the vibes play. */
  voicing: readonly number[];
}
const CHORDS = {
  Gm9: { root: 31, tones: [34, 38, 41, 43], voicing: [58, 62, 65, 69] },
  C13: { root: 36, tones: [40, 43, 34, 31], voicing: [58, 62, 64, 69] },
  Fmaj9: { root: 29, tones: [33, 36, 40, 41], voicing: [57, 60, 64, 67] },
  D7b9: { root: 38, tones: [42, 33, 36, 30], voicing: [60, 63, 66, 69] },
  Am9: { root: 33, tones: [36, 40, 43, 45], voicing: [60, 64, 67, 71] },
  Bbmaj9: { root: 34, tones: [38, 41, 45, 46], voicing: [62, 65, 69, 72] },
  Bbm6: { root: 34, tones: [37, 41, 43, 46], voicing: [61, 65, 67, 72] },
} satisfies Record<string, Chord>;
type ChordName = keyof typeof CHORDS;

/** Sixteen bars that lead back into themselves: the last bar pulls to the first. */
export const FORM: readonly (readonly ChordName[])[] = [
  ['Gm9'], ['C13'], ['Fmaj9'], ['D7b9'], ['Gm9'], ['C13'], ['Am9', 'D7b9'], ['Gm9', 'C13'],
  ['Bbmaj9'], ['Bbm6'], ['Am9'], ['D7b9'], ['Gm9'], ['C13'], ['Fmaj9', 'D7b9'], ['Gm9', 'C13'],
];

/** Where the vibes play chords in each bar: [beat, length]. Mostly space. */
const COMPING: readonly (readonly (readonly [number, number])[])[] = [
  [[0, 1.4], [1 + SWING, 0.5]], [[2 + SWING, 1]], [[0, 2.6]], [[1 + SWING, 0.6], [3, 0.5]],
  [[0, 1.4], [1 + SWING, 0.5]], [[1, 0.5], [2 + SWING, 1]], [[0, 1.2], [2, 1.2]], [[SWING, 0.5]],
  [[0, 2.6]], [[1 + SWING, 1.6]], [[0, 1.4], [1 + SWING, 0.5]], [[2 + SWING, 1]],
  [[0, 0.6], [2, 0.5]], [[1 + SWING, 1.6]], [[0, 1.2], [2, 1.2]], [[SWING, 0.5]],
];

/** Short single-note answers at the ends of phrases: bar, then [beat, pitch, length]. */
const FILLS: Readonly<Record<number, readonly (readonly [number, number, number])[]>> = {
  3: [[0, 72, 0.6], [SWING, 74, 0.4]],
  7: [[2, 76, 0.6], [2 + SWING, 74, 0.3], [3, 72, 0.6], [3 + SWING, 69, 0.4]],
  11: [[1, 75, 0.5], [1 + SWING, 74, 0.3], [2, 72, 1]],
  15: [[2, 74, 0.6], [2 + SWING, 76, 0.4], [3 + SWING, 77, 0.4]],
};

function playBar(write: Add, bar: number): void {
  const rng = createRng(100 + bar);
  const add: Add = (beat, instrument, volume, rest) => write(beat, instrument, volume * (0.88 + 0.24 * rng()), rest);

  // Ride: ding, ding-a, ding, ding-a. The skip notes are lighter, and one is left out now and then.
  for (const [beat, volume] of [[0, 0.62], [1, 0.8], [1 + SWING, 0.42], [2, 0.62], [3, 0.8], [3 + SWING, 0.42]]) {
    if (beat === 1 + SWING && bar % 4 === 2) continue;
    add(beat, 'ride', volume);
  }
  for (const beat of [1, 3]) {
    add(beat, 'hat', 0.6);
    add(beat, 'snare', 0.5);
  }
  for (const beat of [0, 1, 2, 3]) add(beat, 'brush', beat % 2 ? 0.75 : 0.5);
  if (bar % 8 === 7) add(3 + SWING, 'snare', 0.45);

  // Walking bass: the root on each new chord, chord notes after, then a step into the next root.
  const chords = FORM[bar].map((name): Chord => CHORDS[name]);
  const each = BEATS_PER_BAR / chords.length;
  chords.forEach((chord, c) => {
    const nextRoot = (chords[c + 1] ?? CHORDS[FORM[(bar + 1) % FORM.length][0]]).root;
    const from = Math.floor(rng() * chord.tones.length);
    for (let i = 0; i < each; i++) {
      const last = i === each - 1;
      const pitch = i === 0 ? chord.root : last ? nextRoot + (nextRoot > 29 && rng() < 0.6 ? -1 : 1) : chord.tones[(from + i) % chord.tones.length];
      add(c * each + i, 'bass', i === 0 ? 0.95 : 0.82, { pitch, length: 0.92 });
    }
  });

  for (const [beat, length] of COMPING[bar]) {
    const chord = chords[Math.min(chords.length - 1, Math.floor(beat / each))];
    chord.voicing.forEach((pitch, i) => add(beat, 'vibes', i === chord.voicing.length - 1 ? 0.6 : 0.45, { pitch, length }));
  }
  for (const [beat, pitch, length] of FILLS[bar] ?? []) add(beat, 'vibes', 0.62, { pitch, length });
}

function finish(add: Add): void {
  // The build: C7 walking down to F, the vibes climbing over it, a snare pick-up into the chord.
  const { C13, Fmaj9 } = CHORDS;
  [36, 34, 31, 28].forEach((pitch, beat) => {
    add(beat, 'bass', 0.88, { pitch, length: 0.92 });
    add(beat, 'ride', beat % 2 ? 0.8 : 0.62);
    add(beat, 'brush', beat % 2 ? 0.75 : 0.5);
  });
  for (const beat of [1, 3]) add(beat, 'hat', 0.6);
  for (const pitch of C13.voicing) add(0, 'vibes', 0.45, { pitch, length: 1.6 });
  [[2, 67], [2 + SWING, 69], [3, 70], [3 + SWING, 74]].forEach(([beat, pitch]) => add(beat, 'vibes', 0.6, { pitch, length: 0.5 }));
  add(3, 'snare', 0.45);
  add(3 + SWING, 'snare', 0.6);

  // Home. Everyone lands together and lets it ring.
  for (const pitch of [...Fmaj9.voicing, 72]) add(RESOLVE, 'vibes', 0.55, { pitch, length: 6 });
  add(RESOLVE, 'bass', 1, { pitch: 29, length: 6 });
  add(RESOLVE, 'ride', 0.95);
  add(RESOLVE, 'snare', 0.7);
  add(RESOLVE, 'hat', 0.6);
}

/** A relaxed swing in F for a small jazz band. */
export const JAZZ: Track = {
  id: 'jazz',
  name: 'Jazz',
  description: 'A relaxed swing with brushes, walking bass and vibes.',
  bpm: 112,
  bars: FORM.length,
  echo: 1,
  count: (add, beat) => add(0, 'stick', beat % BEATS_PER_BAR === 0 ? 0.9 : 0.7),
  bar: playBar,
  finish,
};
