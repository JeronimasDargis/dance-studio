import { RESOLVE, type Add, type Track } from './score';

interface Chord {
  root: number;
  voicing: readonly number[];
}
const CHORDS = {
  Em9: { root: 40, voicing: [62, 67, 71] },
  A13: { root: 33, voicing: [61, 67, 71] },
  Cmaj7: { root: 36, voicing: [64, 67, 71] },
  D6: { root: 38, voicing: [62, 66, 71] },
  Bm7: { root: 35, voicing: [62, 66, 69] },
  Am7: { root: 33, voicing: [60, 64, 67] },
  B7: { root: 35, voicing: [63, 66, 69] },
} satisfies Record<string, Chord>;

/** Eight bars rocking between two chords, then eight that keep moving. */
const FORM: readonly (keyof typeof CHORDS)[] = ['Em9', 'Em9', 'A13', 'A13', 'Em9', 'Em9', 'A13', 'B7', 'Cmaj7', 'D6', 'Bm7', 'Em9', 'Cmaj7', 'D6', 'Am7', 'B7'];
const CHORUS = 8;

/** Four quick notes in one beat: the sweep that strings make into a new phrase. */
const sweep = (beat: number, pitches: readonly number[]) => pitches.map((pitch, i) => [beat + i / 4, pitch, 0.25] as const);

/** The strings' tune, bar by bar: [beat, pitch, length]. Long notes joined by sweeps. */
const TUNE: readonly (readonly (readonly [number, number, number])[])[] = [
  [[0, 71, 3], ...sweep(3, [71, 74, 76, 78])],
  [[0, 79, 1.5], [1.5, 78, 0.5], [2, 74, 2]],
  [[0, 73, 3], ...sweep(3, [73, 74, 76, 78])],
  [[0, 79, 1], [1, 78, 0.5], [1.5, 76, 0.5], [2, 73, 2]],
  [[0, 71, 3], ...sweep(3, [74, 76, 78, 79])],
  [[0, 83, 1.5], [1.5, 79, 0.5], [2, 78, 2]],
  [[0, 76, 1.5], [1.5, 78, 0.5], [2, 81, 2]],
  [[0, 81, 1], [1, 78, 1], ...sweep(2, [71, 73, 75, 76]), ...sweep(3, [78, 79, 81, 83])],
  [[0, 83, 1.5], [1.5, 79, 0.5], [2, 76, 1.5], [3.5, 78, 0.5]],
  [[0, 81, 1.5], [1.5, 78, 0.5], [2, 74, 2]],
  [[0, 78, 0.75], [0.75, 81, 0.75], [1.5, 83, 0.5], [2, 81, 1], [3, 78, 1]],
  [[0, 79, 1], [1, 76, 0.5], [1.5, 79, 0.5], [2, 83, 2]],
  [[0, 83, 1.5], [1.5, 79, 0.5], [2, 76, 1.5], [3.5, 78, 0.5]],
  [[0, 81, 1.5], [1.5, 78, 0.5], [2, 86, 2]],
  [[0, 84, 1], [1, 81, 1], [2, 79, 1], [3, 76, 1]],
  [[0, 75, 1], [1, 78, 1], ...sweep(2, [71, 73, 75, 76]), ...sweep(3, [78, 79, 81, 83])],
];

/** The bass gallops: a low note on the beat and two an octave up. [beat, semitones above the root]. */
const GALLOP: readonly (readonly [number, number])[] = [[0, 0], [0.5, 12], [0.75, 12], [1, 0], [1.5, 12], [1.75, 12], [2, 0], [2.5, 12], [2.75, 12], [3, 0], [3.5, 7], [3.75, 12]];
/** The guitar's choked strums: [beat, volume]. */
const STRUMS: readonly (readonly [number, number])[] = [[0.25, 0.4], [0.5, 0.75], [1, 0.45], [1.25, 0.4], [1.75, 0.8], [2.25, 0.4], [2.5, 0.75], [3, 0.45], [3.25, 0.8], [3.75, 0.5]];

function rhythm(add: Add, root: number): void {
  for (const beat of [0, 1, 2, 3]) {
    add(beat, 'kick', 0.8);
    add(beat + 0.5, 'sizzle', 0.9);
  }
  for (const beat of [1, 3]) add(beat, 'backbeat', 0.8);
  for (const [beat, up] of GALLOP) add(beat, 'finger-bass', up ? 0.7 : 0.95, { pitch: root + up, length: up ? 0.2 : 0.42 });
}

function playBar(add: Add, bar: number): void {
  const { root, voicing } = CHORDS[FORM[bar]];
  const chorus = bar >= CHORUS;
  rhythm(add, root);
  for (const [beat, volume] of STRUMS) for (const pitch of voicing) add(beat, 'scratch', volume, { pitch, length: 0.24 });
  if (chorus) for (const pitch of voicing) add(0, 'soar', 0.3, { pitch, length: 3.9 });
  for (const [beat, pitch, length] of TUNE[bar]) {
    const volume = length < 0.5 ? 0.6 : 0.75;
    add(beat, 'soar', volume, { pitch, length });
    // Violins in octaves are half of the sound of disco.
    add(beat, 'soar', volume * 0.7, { pitch: pitch - 12, length });
  }
}

function finish(add: Add): void {
  // The build: everything on B while the snare doubles up and the strings race to the top.
  const { B7 } = CHORDS;
  rhythm(add, B7.root);
  for (const pitch of B7.voicing) add(0, 'soar', 0.4, { pitch, length: 3.9 });
  [2, 2.5, 3.25, 3.5, 3.75].forEach((beat, i) => add(beat, 'backbeat', 0.45 + i * 0.1));
  [59, 61, 63, 64, 66, 69, 71, 73].forEach((pitch, i) => add(i / 4, 'soar', 0.5 + i * 0.03, { pitch, length: 0.25 }));
  [71, 73, 75, 76, 78, 81, 83, 87].forEach((pitch, i) => add(2 + i / 4, 'soar', 0.7 + i * 0.03, { pitch, length: 0.25 }));

  add(RESOLVE, 'kick', 1);
  add(RESOLVE, 'backbeat', 0.9);
  add(RESOLVE, 'sizzle', 1);
  add(RESOLVE, 'finger-bass', 1, { pitch: 28, length: 5 });
  add(RESOLVE, 'finger-bass', 0.8, { pitch: 40, length: 5 });
  for (const pitch of [64, 68, 71, 73, 78, 88]) add(RESOLVE, 'soar', 0.7, { pitch, length: 5 });
}

/** Disco in E minor, ending in the major: four on the floor, octave bass, sweeping strings. */
export const DISCO: Track = {
  id: 'disco',
  name: 'Disco',
  description: 'Four on the floor, with octave bass, hissing hi-hats and sweeping strings.',
  bpm: 118,
  bars: FORM.length,
  echo: 0.8,
  count: (add, beat) => add(0, 'backbeat', beat === 0 ? 0.8 : 0.65),
  bar: playBar,
  finish,
};
