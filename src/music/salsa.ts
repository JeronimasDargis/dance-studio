import { RESOLVE, type Add, type Track } from './score';

interface Chord {
  root: number;
  /** The line the pianist's hands play in octaves, and the two notes they rock against it. */
  outer: number;
  inner: readonly [number, number];
}
const CHORDS = {
  Cm: { root: 36, outer: 60, inner: [63, 67] },
  C7: { root: 36, outer: 58, inner: [64, 67] },
  Fm: { root: 41, outer: 60, inner: [65, 68] },
  G7: { root: 43, outer: 59, inner: [62, 65] },
  Ab: { root: 44, outer: 60, inner: [63, 68] },
  Bb7: { root: 34, outer: 58, inner: [62, 68] },
  Eb: { root: 39, outer: 58, inner: [63, 67] },
} satisfies Record<string, Chord>;
type ChordName = keyof typeof CHORDS;

/**
 * Salsa counts twice as fast as the dancers do, so one bar here is two of its own: a chord for each
 * half, and exactly one round of the clave. Eight bars of verse, then eight of mambo for the horns.
 */
const FORM: readonly (readonly [ChordName, ChordName])[] = [
  ['Cm', 'Fm'], ['G7', 'Cm'], ['Cm', 'Fm'], ['G7', 'G7'], ['Ab', 'Eb'], ['Fm', 'Cm'], ['Ab', 'Fm'], ['G7', 'G7'],
  ['Cm', 'C7'], ['Fm', 'Bb7'], ['Eb', 'Ab'], ['G7', 'Cm'], ['Cm', 'C7'], ['Fm', 'Bb7'], ['Eb', 'Ab'], ['G7', 'G7'],
];
const MAMBO = 8;

/** Two strokes, then three. Everything else in the band leans on this. */
const CLAVE = [0.5, 1, 2, 2.75, 3.5];
/** The montuno: one stroke on the beat, then everything between the beats. True where the hands play octaves. */
const MONTUNO: readonly (readonly [number, boolean])[] = [[0, true], [0.5, false], [0.75, true], [1.25, false], [1.75, true], [2.25, true], [2.75, false], [3.25, true], [3.75, false]];

/** The horns, bar by bar: [beat, pitch, length]. Calls at first, then punches. */
const HORNS: Readonly<Record<number, readonly (readonly [number, number, number])[]>> = {
  1: [[2.75, 72, 0.2], [3, 75, 0.45], [3.5, 74, 0.2], [3.75, 72, 0.5]],
  3: [[0.5, 74, 0.2], [0.75, 77, 0.6], [1.5, 79, 0.8], [2.5, 77, 0.2], [2.75, 74, 0.2], [3, 71, 0.8]],
  5: [[2.75, 75, 0.2], [3, 79, 0.45], [3.5, 77, 0.2], [3.75, 75, 0.5]],
  7: [[0.5, 74, 0.2], [0.75, 77, 0.2], [1, 79, 0.4], [1.5, 80, 1], [2.75, 79, 0.2], [3, 77, 0.2], [3.25, 74, 0.2], [3.5, 71, 0.4]],
  8: [[0, 84, 0.2], [0.75, 84, 0.2], [1.5, 82, 0.4], [2.5, 79, 0.2], [2.75, 82, 0.2], [3.5, 79, 0.4]],
  9: [[0, 80, 0.4], [0.75, 77, 0.2], [1.5, 80, 0.4], [2.5, 82, 0.2], [2.75, 80, 0.2], [3.5, 77, 0.4]],
  10: [[0, 79, 0.4], [0.75, 75, 0.2], [1.5, 79, 0.4], [2.5, 80, 0.2], [2.75, 79, 0.2], [3.5, 75, 0.4]],
  11: [[0, 77, 0.4], [0.75, 74, 0.2], [1.5, 71, 0.4], [2, 72, 1.2]],
  12: [[0, 84, 0.2], [0.75, 84, 0.2], [1.5, 82, 0.4], [2.5, 79, 0.2], [2.75, 82, 0.2], [3.5, 79, 0.4]],
  13: [[0, 80, 0.4], [0.75, 77, 0.2], [1.5, 80, 0.4], [2.5, 82, 0.2], [2.75, 80, 0.2], [3.5, 77, 0.4]],
  14: [[0, 79, 0.2], [0.5, 80, 0.2], [1, 82, 0.4], [1.5, 84, 1.2], [3, 84, 0.2], [3.5, 82, 0.4]],
  15: [[0, 83, 0.4], [0.75, 79, 0.2], [1.5, 83, 0.6], [2.5, 86, 0.2], [2.75, 83, 0.2], [3, 79, 0.8]],
};

/** The second horn: the nearest note of the chord a third or more below. */
function under(pitch: number, { root, outer, inner }: Chord): number {
  const notes = [root, outer, ...inner].map((p) => p % 12);
  let below = pitch - 3;
  while (!notes.includes(below % 12)) below--;
  return below;
}

function percussion(add: Add, loud: number): void {
  for (const beat of CLAVE) add(beat, 'clave', 0.85);
  for (const beat of [0, 1, 2, 3]) add(beat, 'cowbell', 0.75 * loud);
  for (const beat of [0.5, 1.5, 2.5, 3.5]) add(beat, 'cowbell', 0.35 * loud);
  for (let i = 0; i < 16; i++) add(i / 4, 'maracas', i % 2 ? 0.5 : 0.8);
  for (const half of [0, 2]) {
    add(half, 'conga-heel', 0.7);
    add(half + 0.25, 'conga-heel', 0.45);
    add(half + 0.5, 'conga-slap', 0.85);
    add(half + 0.75, 'conga-heel', 0.4);
    add(half + 1, 'conga-heel', 0.7);
    add(half + 1.25, 'conga-heel', 0.45);
    add(half + 1.5, 'conga-open', 0.85);
    add(half + 1.75, 'conga-open', 0.95);
  }
}

function montuno(add: Add, at: (beat: number) => Chord, volume: number): void {
  for (const [beat, octaves] of MONTUNO) {
    // The last stroke of each half already belongs to the chord that follows.
    const { outer, inner } = at(beat + 0.25);
    for (const pitch of octaves ? [outer, outer + 12] : inner) add(beat, 'piano', volume, { pitch, length: 0.3 });
  }
}

function playBar(add: Add, bar: number): void {
  const [first, second] = FORM[bar].map((name): Chord => CHORDS[name]);
  const next = CHORDS[FORM[(bar + 1) % FORM.length][0]];
  const at = (beat: number): Chord => (beat < 2 ? first : beat < 4 ? second : next);
  const mambo = bar >= MAMBO;
  percussion(add, mambo ? 1 : 0.7);
  montuno(add, at, mambo ? 0.38 : 0.5);

  // The bass skips the first beat and lands each new chord early.
  if (bar % MAMBO === 0) add(0, 'bass', 0.75, { pitch: first.root, length: 0.6 });
  for (const half of [0, 2]) {
    const now = at(half);
    add(half + 0.75, 'bass', 0.65, { pitch: now.root + (now.root > 38 ? -5 : 7), length: 0.7 });
    add(half + 1.5, 'bass', 0.78, { pitch: at(half + 2).root, length: 1.1 });
  }
  for (const [beat, pitch, length] of HORNS[bar] ?? []) {
    add(beat, 'brass', mambo ? 0.85 : 0.7, { pitch, length });
    add(beat, 'brass', mambo ? 0.65 : 0.5, { pitch: under(pitch, at(beat)), length });
  }
  if (bar % MAMBO === MAMBO - 1) [3, 3.25, 3.5, 3.75].forEach((beat, i) => add(beat, 'timbale', 0.6 + i * 0.1));
}

function finish(add: Add): void {
  // The build: the band sits on G while the horns climb and the timbales roll.
  const { G7 } = CHORDS;
  percussion(add, 1);
  montuno(add, () => G7, 0.42);
  [[0, 43], [0.75, 38], [1.5, 43], [2.75, 38], [3.5, 43]].forEach(([beat, pitch]) => add(beat, 'bass', 0.75, { pitch, length: 0.6 }));
  [[0, 71], [0.75, 74], [1.5, 77], [2.5, 79], [3, 80], [3.5, 83]].forEach(([beat, pitch], i) => {
    add(beat, 'brass', 0.65 + i * 0.05, { pitch, length: 0.4 });
    add(beat, 'brass', 0.5 + i * 0.04, { pitch: under(pitch, G7), length: 0.4 });
  });
  for (let i = 0; i < 8; i++) add(2 + i / 4, 'timbale', 0.35 + i * 0.07);

  for (const pitch of [67, 72, 75, 79, 84]) add(RESOLVE, 'brass', 0.55, { pitch, length: 4.5 });
  for (const pitch of [48, 60, 63, 67, 72]) add(RESOLVE, 'piano', 0.6, { pitch, length: 6 });
  add(RESOLVE, 'bass', 1, { pitch: 36, length: 5 });
  for (const drum of ['clave', 'cowbell', 'conga-open', 'timbale'] as const) add(RESOLVE, drum, 0.95);
}

/** Salsa in C minor: a two-three clave, congas, a piano montuno and horns. */
export const SALSA: Track = {
  id: 'salsa',
  name: 'Salsa',
  description: 'Busy and sunny, with clave, congas, rolling piano and horns.',
  bpm: 104,
  bars: FORM.length,
  echo: 0.7,
  count: (add, beat) => add(0, 'clave', beat === 0 ? 1 : 0.85),
  bar: playBar,
  finish,
};
