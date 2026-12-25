import { createRng } from '../core/rng';
import { RESOLVE, type Add, type Track } from './score';

/** The quick notes between the beats come late, which is what makes the beat lean back. */
export const LATE = 0.3;

interface Chord {
  root: number;
  voicing: readonly number[];
}
const CHORDS = {
  Bbm7: { root: 34, voicing: [61, 65, 68, 70] },
  Gbmaj9: { root: 30, voicing: [58, 61, 65, 68] },
  Ebm7: { root: 39, voicing: [61, 66, 70] },
  F7: { root: 29, voicing: [57, 63, 68, 72] },
  Ab9: { root: 32, voicing: [61, 66, 70] },
  Dbmaj9: { root: 37, voicing: [60, 63, 65, 68] },
} satisfies Record<string, Chord>;

/** A four-bar loop twice, then eight bars that open out. */
const FORM: readonly (keyof typeof CHORDS)[] = [
  'Bbm7', 'Gbmaj9', 'Ebm7', 'F7', 'Bbm7', 'Gbmaj9', 'Ebm7', 'F7',
  'Gbmaj9', 'Dbmaj9', 'Ebm7', 'F7', 'Dbmaj9', 'Gbmaj9', 'Ebm7', 'Ab9',
];
const HOOK = 8;

/** Two bars of kick drum: [beat, volume]. */
const KICKS: readonly (readonly (readonly [number, number])[])[] = [
  [[0, 1], [1 + LATE + 0.5, 0.6], [2.5, 0.9]],
  [[0, 1], [LATE + 0.5, 0.6], [2, 0.75], [2.5, 0.85], [3 + LATE + 0.5, 0.55]],
];

/** The flute, bar by bar: [beat, pitch, length]. Sparse, with room to breathe. */
const FLUTE: Readonly<Record<number, readonly (readonly [number, number, number])[]>> = {
  0: [[0.5, 77, 0.5], [1, 75, 0.3], [1 + LATE, 73, 1.2]],
  1: [[2.5, 70, 0.5], [3, 73, 0.8]],
  2: [[0.5, 75, 0.5], [1, 77, 0.3], [1 + LATE, 75, 0.6], [2, 73, 1.4]],
  3: [[1.5, 72, 0.5], [2, 75, 0.5], [2.5, 72, 1]],
  4: [[0.5, 77, 0.5], [1, 80, 0.3], [1 + LATE, 77, 1.2]],
  5: [[2.5, 77, 0.3], [2.8, 75, 0.2], [3, 73, 0.8]],
  6: [[0.5, 75, 0.5], [1, 73, 0.3], [1 + LATE, 70, 1.6]],
  8: [[0, 82, 1.7], [1.8, 80, 0.2], [2, 77, 1.6]],
  9: [[0, 77, 0.8], [0.8, 75, 0.2], [1, 77, 1.4], [2.5, 80, 0.5], [3, 77, 0.8]],
  10: [[0, 73, 2.2], [2.5, 75, 0.5], [3, 78, 0.8]],
  11: [[0, 75, 2.6]],
  12: [[0, 80, 1.7], [1.8, 82, 0.2], [2, 77, 1.6]],
  13: [[0, 75, 0.8], [0.8, 73, 0.2], [1, 77, 1.4], [2.5, 78, 0.5], [3, 80, 0.8]],
  14: [[0, 82, 1], [1, 78, 0.5], [1.5, 77, 0.5], [2, 75, 1.6]],
  15: [[0.5, 73, 0.5], [1, 75, 0.5], [1.5, 78, 1.6]],
};

function playBar(add: Add, bar: number): void {
  const rng = createRng(300 + bar);
  const { root, voicing } = CHORDS[FORM[bar]];
  const open = bar >= HOOK;

  for (const [beat, volume] of KICKS[bar % 2]) add(beat, 'boom', volume);
  for (const beat of [1, 3]) add(beat, 'crack', 0.9);
  if (bar % 4 === 3) add(3 + LATE + 0.5, 'crack', 0.4);
  for (const beat of [0, 1, 2, 3]) {
    add(beat, 'hat', 0.75);
    add(beat + 0.5, 'hat', 0.5);
    if (rng() < 0.45) add(beat + LATE, 'hat', 0.25);
    if (rng() < 0.3) add(beat + LATE + 0.5, 'hat', 0.3);
  }

  // The bass says little: the root, then a push into the second half with a note that leans on the next bar.
  add(0, 'sub', 1, { pitch: root, length: 1.5 });
  add(1 + LATE + 0.5, 'sub', 0.75, { pitch: root, length: 0.5 });
  add(2.5, 'sub', 0.95, { pitch: root < 33 ? root + 12 : root, length: 0.9 });
  if (bar % 2) add(3.5, 'sub', 0.8, { pitch: root + 7, length: 0.45 });

  for (const pitch of voicing) add(0, 'keys', open ? 0.6 : 0.7, { pitch, length: 2.2 });
  for (const pitch of voicing.slice(1)) add(bar % 2 ? 2.5 : 2 + LATE + 0.5, 'keys', 0.45, { pitch, length: 0.9 });
  for (const [beat, pitch, length] of FLUTE[bar] ?? []) add(beat, 'flute', open ? 0.85 : 0.7, { pitch, length });
}

function finish(add: Add): void {
  // The build: the electric piano climbs over F while the snare fills in the gaps.
  const { F7, Bbm7 } = CHORDS;
  for (const beat of [0, 1, 2, 3]) {
    add(beat, 'hat', 0.75);
    add(beat + 0.5, 'hat', 0.5);
  }
  [[0, 1], [1.5, 0.7], [2.5, 0.9]].forEach(([beat, volume]) => add(beat, 'boom', volume));
  [[1, 0.8], [2, 0.5], [2.5, 0.55], [3, 0.8], [3 + LATE, 0.6], [3.5, 0.75], [3.5 + LATE, 0.9]].forEach(([beat, volume]) => add(beat, 'crack', volume));
  for (const pitch of F7.voicing) add(0, 'keys', 0.6, { pitch, length: 2 });
  [[0, 29], [1.5, 29], [2, 33], [3, 36]].forEach(([beat, pitch]) => add(beat, 'sub', 0.9, { pitch, length: 0.8 }));
  [[1, 63], [1.5, 65], [2, 68], [2.5, 69], [3, 72], [3.5, 75]].forEach(([beat, pitch], i) => add(beat, 'keys', 0.6 + i * 0.06, { pitch, length: 0.6 }));
  add(2, 'flute', 0.7, { pitch: 75, length: 1 });
  add(3, 'flute', 0.8, { pitch: 81, length: 0.9 });

  add(RESOLVE, 'boom', 1);
  add(RESOLVE, 'crack', 0.7);
  add(RESOLVE, 'hat', 0.8);
  add(RESOLVE, 'sub', 1, { pitch: Bbm7.root, length: 4.5 });
  for (const pitch of [58, ...Bbm7.voicing]) add(RESOLVE, 'keys', 0.75, { pitch, length: 6 });
  for (const pitch of [77, 82]) add(RESOLVE, 'flute', 0.65, { pitch, length: 4.5 });
}

/** Laid-back hip-hop in B flat minor: a dusty beat, very low bass, electric piano and flute. */
export const HIP_HOP: Track = {
  id: 'hip-hop',
  name: 'Hip-hop',
  description: 'Laid back and low, with a dusty beat, deep bass and electric piano.',
  bpm: 100,
  bars: FORM.length,
  echo: 0.6,
  count: (add, beat) => add(0, 'stick', beat === 0 ? 0.9 : 0.7),
  bar: playBar,
  finish,
};
