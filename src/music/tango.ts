import { BEATS_PER_BAR, RESOLVE, type Add, type Track } from './score';

interface Chord {
  bass: number;
  /** Struck short by the strings, and squeezed by the bandoneon in the second half. */
  voicing: readonly number[];
}
const CHORDS = {
  Gm: { bass: 31, voicing: [58, 62, 67] },
  D7: { bass: 38, voicing: [57, 60, 66] },
  Cm: { bass: 36, voicing: [60, 63, 67] },
  Eb: { bass: 39, voicing: [58, 63, 67] },
  Ab: { bass: 32, voicing: [60, 63, 68] },
} satisfies Record<string, Chord>;

/** Eight strict bars for the bandoneon, then eight where the violin sings and the accents fall three, three, two. */
const FORM: readonly (readonly (keyof typeof CHORDS)[])[] = [
  ['Gm'], ['Gm'], ['D7'], ['D7'], ['Cm'], ['Gm'], ['Cm', 'D7'], ['Gm'],
  ['Eb'], ['D7'], ['Cm'], ['Gm'], ['Ab'], ['D7'], ['Gm', 'Cm'], ['D7'],
];
const SONG = 8;
/** Three, three and two quavers. */
const ACCENTS = [0, 1.5, 3];

/** The bandoneon's tune in the first half: [beat, pitch, length]. Clipped, with turns that snap back. */
const SNAP: readonly (readonly (readonly [number, number, number])[])[] = [
  [[0, 74, 0.7], [0.75, 73, 0.2], [1, 74, 0.4], [2, 70, 0.7], [2.75, 69, 0.2], [3, 70, 0.4]],
  [[0, 67, 1], [1.5, 70, 0.4], [2, 74, 1.4], [3.5, 72, 0.22], [3.75, 70, 0.22]],
  [[0, 69, 0.7], [0.75, 68, 0.2], [1, 69, 0.4], [2, 72, 0.7], [2.75, 71, 0.2], [3, 72, 0.4]],
  [[0, 66, 1], [1.5, 69, 0.4], [2, 74, 1.4], [3.5, 75, 0.22], [3.75, 74, 0.22]],
  [[0, 75, 0.7], [0.75, 74, 0.2], [1, 75, 0.4], [2, 79, 0.7], [2.75, 78, 0.2], [3, 79, 0.4]],
  [[0, 74, 1], [1.5, 70, 0.4], [2, 67, 1.4]],
  [[0, 72, 0.4], [0.5, 75, 0.4], [1, 79, 0.4], [1.5, 75, 0.4], [2, 74, 0.4], [2.5, 72, 0.4], [3, 69, 0.4], [3.5, 66, 0.4]],
  [[0, 67, 0.4], [1, 70, 0.4], [2, 67, 0.7], [3, 74, 0.4], [3.5, 77, 0.4]],
];
/** The violin's in the second: long and pleading. */
const SING: readonly (readonly (readonly [number, number, number])[])[] = [
  [[0, 79, 2.5], [2.5, 77, 0.5], [3, 75, 1]],
  [[0, 74, 3], [3, 78, 1]],
  [[0, 79, 1.5], [1.5, 75, 0.5], [2, 72, 2]],
  [[0, 70, 3], [3, 74, 1]],
  [[0, 80, 2.5], [2.5, 79, 0.5], [3, 75, 1]],
  [[0, 78, 1.5], [1.5, 81, 0.5], [2, 84, 2]],
  [[0, 82, 1], [1, 79, 1], [2, 75, 1], [3, 72, 1]],
  [[0, 74, 1], [1, 72, 1], [2, 69, 1], [3, 66, 1]],
];

function playBar(add: Add, bar: number): void {
  const chords = FORM[bar].map((name): Chord => CHORDS[name]);
  const at = (beat: number) => chords[Math.floor((beat / BEATS_PER_BAR) * chords.length)];
  const next: Chord = CHORDS[FORM[(bar + 1) % FORM.length][0]];
  const song = bar >= SONG;

  // Marcato: the strings bite every beat, hardest on the first and third.
  for (const beat of [0, 1, 2, 3]) {
    const strong = beat % 2 === 0;
    for (const pitch of at(beat).voicing) add(beat, 'staccato', (strong ? 1 : 0.6) * (song ? 0.75 : 1), { pitch, length: 0.45 });
    if (!song) add(beat, 'bass', strong ? 0.85 : 0.6, { pitch: at(beat).bass + (strong ? 0 : at(beat).bass < 34 ? 7 : -5), length: 0.5 });
  }
  if (song) {
    for (const beat of ACCENTS) {
      add(beat, 'bass', 0.85, { pitch: at(beat).bass, length: 0.7 });
      add(beat, 'knock', beat ? 0.7 : 0.9);
      for (const pitch of at(beat).voicing) add(beat, 'bandoneon', 0.5, { pitch: pitch + 12, length: 0.4 });
    }
    for (const [beat, pitch, length] of SING[bar - SONG]) {
      add(beat, 'violin', 0.95, { pitch, length });
      add(beat, 'violin', 0.45, { pitch: pitch - 12, length });
    }
  } else {
    for (const [beat, pitch, length] of SNAP[bar]) {
      add(beat, 'bandoneon', 0.9, { pitch, length });
      if (length >= 0.7) add(beat, 'bandoneon', 0.5, { pitch: pitch - 12, length });
    }
    if (bar % 2) for (const beat of [0.5, 1.5]) add(beat, 'scrape', 0.8);
  }
  // The bass drags itself into the next bar from just below.
  add(3.75, 'bass', 0.6, { pitch: next.bass - 1, length: 0.24 });
}

function finish(add: Add): void {
  // The build: strings hammering in quavers under a chromatic climb.
  const { D7 } = CHORDS;
  for (let i = 0; i < 8; i++) {
    for (const pitch of D7.voicing) add(i / 2, 'staccato', 0.55 + i * 0.06, { pitch, length: 0.45 });
    add(i / 2, 'bandoneon', 0.6 + i * 0.045, { pitch: [66, 67, 69, 70, 72, 73, 74, 78][i], length: 0.4 });
  }
  for (const beat of [0, 1, 2, 3]) add(beat, 'bass', 0.95, { pitch: beat % 2 ? 33 : 38, length: 0.5 });
  [[0, 72], [1, 74], [2, 78], [3, 81]].forEach(([beat, pitch]) => add(beat, 'violin', 0.7 + beat * 0.08, { pitch, length: 0.9 }));
  // The last two chords of nearly every tango: the first short and hard on beat three, the second home.
  add(3, 'knock', 1);
  for (const pitch of [60, 62, 66]) add(3, 'bandoneon', 0.6, { pitch, length: 0.4 });

  add(RESOLVE, 'knock', 0.9);
  add(RESOLVE, 'bass', 1, { pitch: 31, length: 5 });
  for (const pitch of [55, 58, 62, 67]) add(RESOLVE, 'staccato', 1, { pitch, length: 4 });
  for (const pitch of [62, 67, 70, 74]) add(RESOLVE, 'bandoneon', 0.6, { pitch, length: 4.5 });
  for (const pitch of [70, 79]) add(RESOLVE, 'violin', 0.7, { pitch, length: 4.5 });
}

/** A stern tango in G minor for bandoneon, strings and double bass. */
export const TANGO: Track = {
  id: 'tango',
  name: 'Tango',
  description: 'Sharp and dramatic, with bandoneon, biting strings and a strict pulse.',
  bpm: 115,
  bars: FORM.length,
  echo: 1.3,
  count: (add, beat) => add(0, 'knock', beat === 0 ? 1 : 0.8),
  bar: playBar,
  finish,
};
