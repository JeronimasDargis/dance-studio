import { RESOLVE, type Add, type Track } from './score';

interface Chord {
  root: number;
  voicing: readonly number[];
}
const CHORDS = {
  D: { root: 38, voicing: [62, 66, 69] },
  Bm: { root: 35, voicing: [59, 62, 66] },
  G: { root: 31, voicing: [59, 62, 67] },
  A: { root: 33, voicing: [61, 64, 69] },
  'F#m': { root: 30, voicing: [61, 66, 69] },
} satisfies Record<string, Chord>;

/** Eight bars of verse, then eight of chorus. */
const FORM: readonly (keyof typeof CHORDS)[] = ['D', 'Bm', 'G', 'A', 'D', 'Bm', 'G', 'A', 'G', 'A', 'F#m', 'Bm', 'G', 'A', 'D', 'A'];
const CHORUS = 8;

/** The hook, bar by bar: [beat, pitch, length]. The verse skips along in dotted notes and the chorus sings over the beat. */
const HOOK: readonly (readonly (readonly [number, number, number])[])[] = [
  [[0, 78, 0.6], [0.75, 81, 0.6], [1.5, 78, 0.4], [2, 76, 0.6], [2.75, 74, 0.6], [3.5, 76, 0.4]],
  [[0, 78, 1.2], [1.5, 74, 0.4], [2, 71, 0.6], [2.75, 74, 1]],
  [[0, 79, 0.6], [0.75, 83, 0.6], [1.5, 79, 0.4], [2, 78, 0.6], [2.75, 74, 0.6], [3.5, 79, 0.4]],
  [[0, 76, 1.2], [1.5, 73, 0.4], [2, 76, 0.6], [2.75, 81, 1]],
  [[0, 78, 0.6], [0.75, 81, 0.6], [1.5, 78, 0.4], [2, 76, 0.6], [2.75, 74, 0.6], [3.5, 76, 0.4]],
  [[0, 78, 1.2], [1.5, 74, 0.4], [2, 71, 0.6], [2.75, 74, 1]],
  [[0, 79, 0.6], [0.75, 83, 0.6], [1.5, 79, 0.4], [2, 78, 0.6], [2.75, 74, 0.6], [3.5, 71, 0.4]],
  [[0, 73, 0.6], [0.75, 76, 0.6], [1.5, 81, 1], [3, 81, 0.4], [3.5, 83, 0.4]],
  [[0, 74, 0.5], [0.5, 74, 0.5], [1, 76, 0.5], [1.5, 78, 1.2], [3, 74, 0.5], [3.5, 76, 0.5]],
  [[0.5, 78, 0.5], [1, 76, 0.5], [1.5, 76, 1.2], [3, 73, 0.5], [3.5, 76, 0.5]],
  [[0, 81, 0.7], [0.75, 78, 0.7], [1.5, 73, 0.5], [2, 76, 0.5], [2.5, 78, 1.4]],
  [[0, 74, 0.7], [0.75, 78, 0.7], [1.5, 76, 0.5], [2, 74, 1.6]],
  [[0, 74, 0.5], [0.5, 74, 0.5], [1, 76, 0.5], [1.5, 78, 1.2], [3, 74, 0.5], [3.5, 76, 0.5]],
  [[0.5, 78, 0.5], [1, 76, 0.5], [1.5, 76, 1.2], [3, 76, 0.5], [3.5, 76, 0.5]],
  [[0, 78, 0.5], [0.5, 81, 0.5], [1, 83, 0.5], [1.5, 81, 1.2], [3, 78, 0.5], [3.5, 76, 0.5]],
  [[0, 76, 1.4], [2, 73, 0.5], [2.5, 74, 0.5], [3, 76, 0.9]],
];

function playBar(add: Add, bar: number): void {
  const { root, voicing } = CHORDS[FORM[bar]];
  const chorus = bar >= CHORUS;
  const turnaround = bar % CHORUS === CHORUS - 1;

  for (const beat of [0, 1, 2, 3]) {
    add(beat, 'kick', 0.95);
    add(beat + 0.5, chorus ? 'open-hat' : 'hat', 0.7);
    if (chorus) for (const part of [0.25, 0.75]) add(beat + part, 'hat', 0.3);
  }
  for (const beat of [1, 3]) add(beat, 'clap', 0.85);
  if (turnaround) for (const [beat, volume] of [[3.5, 0.55], [3.75, 0.7]]) add(beat, 'clap', volume);
  if (bar === CHORUS) add(0, 'crash', 0.6);

  if (chorus) {
    // Octaves bouncing in quavers, and chords pushing on every off-beat.
    for (let i = 0; i < 8; i++) add(i / 2, 'synth-bass', i % 2 ? 0.7 : 0.9, { pitch: root + (i % 2 ? 12 : 0), length: 0.42 });
    for (const beat of [0.5, 1.5, 2.5, 3.5]) for (const pitch of voicing) add(beat, 'synth-chord', 0.6, { pitch, length: 0.35 });
  } else {
    for (const [beat, up] of [[0, 0], [0.75, 0], [1.5, 12], [2, 0], [2.75, 0], [3.5, 7]]) add(beat, 'synth-bass', 0.85, { pitch: root + up, length: 0.5 });
    for (const pitch of voicing) add(0, 'synth-chord', 0.3, { pitch, length: 3.8 });
  }
  for (const [beat, pitch, length] of HOOK[bar]) add(beat, 'hook', chorus ? 0.8 : 0.65, { pitch, length });
}

function finish(add: Add): void {
  // The build: everything holds on A while the claps double up and the noise rises.
  const { A, D } = CHORDS;
  add(0, 'riser', 0.8);
  for (const pitch of [...A.voicing, 67]) add(0, 'synth-chord', 0.4, { pitch, length: 3.8 });
  for (let i = 0; i < 8; i++) {
    if (i % 2 === 0) add(i / 2, 'kick', 0.95);
    add(i / 2, 'synth-bass', 0.7 + i * 0.03, { pitch: A.root, length: 0.42 });
  }
  [0, 1, 2, 2.5, 3, 3.25, 3.5, 3.75].forEach((beat, i) => add(beat, 'clap', 0.4 + i * 0.065));
  [69, 73, 76, 79, 81, 85].forEach((pitch, i) => add(1 + i / 2, 'hook', 0.6 + i * 0.05, { pitch, length: 0.45 }));

  add(RESOLVE, 'kick', 1);
  add(RESOLVE, 'clap', 0.8);
  add(RESOLVE, 'crash', 0.9);
  add(RESOLVE, 'synth-bass', 1, { pitch: D.root, length: 5 });
  for (const pitch of [...D.voicing, 74]) add(RESOLVE, 'synth-chord', 0.75, { pitch, length: 5 });
  for (const pitch of [78, 86]) add(RESOLVE, 'hook', 0.75, { pitch, length: 5 });
}

/** Bright dance pop in D: kick on every beat, claps, synth bass and a hook. */
export const POP: Track = {
  id: 'pop',
  name: 'Pop',
  description: 'Bright and quick, with claps, synth bass and a catchy hook.',
  bpm: 124,
  bars: FORM.length,
  echo: 0.5,
  count: (add, beat) => add(0, 'clap', beat === 0 ? 0.8 : 0.65),
  bar: playBar,
  finish,
};
