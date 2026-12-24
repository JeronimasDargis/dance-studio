import { BEATS_PER_BAR, RESOLVE, type Add, type Track } from './score';

interface Chord {
  /** Lowest note, for the cellos. */
  bass: number;
  /** Broken upwards by the piano. */
  piano: readonly [number, number, number, number];
  /** Held by the strings. */
  strings: readonly number[];
}
const CHORDS = {
  Am: { bass: 45, piano: [57, 64, 69, 72], strings: [57, 60, 64] },
  'Am/C': { bass: 48, piano: [60, 64, 69, 72], strings: [57, 60, 64] },
  F: { bass: 41, piano: [53, 60, 65, 69], strings: [57, 60, 65] },
  C: { bass: 48, piano: [55, 60, 64, 67], strings: [55, 60, 64] },
  'C/E': { bass: 40, piano: [55, 60, 64, 67], strings: [55, 60, 64] },
  G: { bass: 43, piano: [55, 62, 67, 71], strings: [55, 59, 62] },
  'G/B': { bass: 47, piano: [55, 59, 62, 67], strings: [55, 59, 62] },
  Dm: { bass: 38, piano: [57, 62, 65, 69], strings: [57, 62, 65] },
  Esus: { bass: 40, piano: [57, 59, 64, 69], strings: [57, 59, 64] },
  E: { bass: 40, piano: [56, 59, 64, 68], strings: [56, 59, 64] },
  E7: { bass: 40, piano: [56, 62, 64, 71], strings: [56, 59, 62] },
} satisfies Record<string, Chord>;

/** Sixteen bars in A minor. The second eight lift towards the major, and the last pulls back home. */
const FORM: readonly (readonly (keyof typeof CHORDS)[])[] = [
  ['Am'], ['F'], ['C'], ['G/B'], ['Am'], ['Dm'], ['Esus', 'E'], ['Am'],
  ['F'], ['C/E'], ['Dm'], ['Am/C'], ['F'], ['G'], ['Am', 'Dm'], ['E7'],
];

/** The violins' tune, bar by bar: [beat, pitch, length]. */
const TUNE: readonly (readonly (readonly [number, number, number])[])[] = [
  [[0, 76, 3], [3, 74, 0.5], [3.5, 72, 0.5]],
  [[0, 72, 2], [2, 69, 1], [3, 72, 1]],
  [[0, 79, 2.5], [2.5, 77, 0.5], [3, 76, 1]],
  [[0, 74, 3], [3, 71, 1]],
  [[0, 72, 1.5], [1.5, 74, 0.5], [2, 76, 2]],
  [[0, 77, 2], [2, 81, 1], [3, 77, 1]],
  [[0, 76, 1], [1, 74, 1], [2, 71, 2]],
  [[0, 69, 3], [3, 76, 1]],
  [[0, 81, 3], [3, 79, 1]],
  [[0, 79, 2], [2, 76, 2]],
  [[0, 77, 3], [3, 76, 1]],
  [[0, 76, 2], [2, 72, 1], [3, 74, 1]],
  [[0, 72, 1], [1, 77, 1], [2, 81, 2]],
  [[0, 83, 2], [2, 81, 1], [3, 79, 1]],
  [[0, 81, 2], [2, 77, 2]],
  [[0, 76, 1], [1, 80, 1], [2, 83, 2]],
];

/** Which notes of the chord the piano plays in each quaver: up and back down. */
const RIPPLE = [0, 1, 2, 3, 2, 3, 2, 1] as const;

function playBar(add: Add, bar: number): void {
  const chords = FORM[bar].map((name): Chord => CHORDS[name]);
  const each = BEATS_PER_BAR / chords.length;
  const full = bar >= FORM.length / 2;
  for (let i = 0; i < 8; i++) {
    const chord = chords[Math.floor(i / 2 / each)];
    const start = (i / 2) % each === 0;
    add(i / 2, 'piano', start ? 0.85 : i % 2 ? 0.5 : 0.68, { pitch: chord.piano[RIPPLE[start ? 0 : i]], length: 1.2 });
  }
  chords.forEach((chord, c) => {
    const at = c * each;
    add(at, 'cello', 0.75, { pitch: chord.bass, length: each });
    for (const pitch of chord.strings) add(at, 'strings', full ? 0.62 : 0.45, { pitch, length: each });
  });
  // Plucked basses keep the pulse under the long notes.
  for (const beat of [0, 1, 2, 3]) {
    const chord = chords[Math.floor(beat / each)];
    add(beat, 'pizzicato', beat % 2 ? 0.55 : 0.8, { pitch: beat % 2 ? chord.piano[0] : chord.bass, length: 0.9 });
  }
  for (const [beat, pitch, length] of TUNE[bar]) {
    add(beat, 'violin', full ? 0.8 : 0.7, { pitch, length });
    if (full && length >= 1) add(beat, 'violin', 0.35, { pitch: pitch - 12, length });
  }
}

function finish(add: Add): void {
  // The build: a drum roll and a climbing scale over E, then home in the major.
  const { E, E7 } = CHORDS;
  add(0, 'cello', 0.85, { pitch: E7.bass, length: 4 });
  for (const pitch of [...E7.strings, 68]) add(0, 'strings', 0.65, { pitch, length: 4 });
  for (const beat of [0, 1, 2, 3]) add(beat, 'pizzicato', 0.8, { pitch: E.bass + (beat % 2 ? 12 : 0), length: 0.9 });
  [64, 66, 68, 69, 71, 73, 74, 76].forEach((pitch, i) => add(i / 2, 'piano', 0.6 + i * 0.045, { pitch, length: 0.8 }));
  [[0, 71], [1, 74], [2, 76], [3, 80]].forEach(([beat, pitch]) => add(beat, 'violin', 0.7 + beat * 0.07, { pitch, length: 1 }));
  for (let i = 0; i < 8; i++) add(2 + i / 4, 'timpani', 0.25 + i * 0.07, { pitch: 40, length: 0.6 });

  add(RESOLVE, 'timpani', 1, { pitch: 45, length: 5 });
  add(RESOLVE, 'cello', 0.95, { pitch: 45, length: 5 });
  add(RESOLVE, 'pizzicato', 1, { pitch: 33, length: 4 });
  for (const pitch of [57, 61, 64, 69]) add(RESOLVE, 'strings', 0.8, { pitch, length: 5 });
  for (const pitch of [45, 57, 64, 69, 73, 76]) add(RESOLVE, 'piano', 0.8, { pitch, length: 6 });
  for (const pitch of [73, 81]) add(RESOLVE, 'violin', 0.75, { pitch, length: 5 });
}

/** A flowing piece in A minor for piano and strings, ending in the major. */
export const CLASSICAL: Track = {
  id: 'classical',
  name: 'Classical',
  description: 'Slower and flowing, with a rippling piano and strings.',
  bpm: 102,
  bars: FORM.length,
  echo: 2,
  count: (add, beat) => add(0, 'pizzicato', beat === 0 ? 0.95 : 0.8, { pitch: beat === 0 ? 57 : 64, length: 0.8 }),
  bar: playBar,
  finish,
};
