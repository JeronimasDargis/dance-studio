import type { Improvement, PastNote, Verdict } from '../core/notes';
import { MAX_LEVEL } from '../core/progression';
import { h } from './dom';
import { SKILL_NAMES } from './labels';

export const VERDICT_NAMES: Record<Verdict, string> = { good: 'Doing well', work: 'Needs work' };

/** What came of one improvement, in a few words. */
export function outcomeOf({ skill, result, level }: Improvement): string {
  const came: Record<Improvement['result'], string> = {
    level: `up to level ${level}`,
    later: 'not this time',
    small: 'only a small slip',
    wrong: 'wrong, and spoiled the note',
    spoiled: 'right, but the note was spoiled',
    fine: level >= MAX_LEVEL ? 'already at the top' : 'was not a struggle',
  };
  return `${SKILL_NAMES[skill]}: ${came[result]}`;
}

export const outcomeTags = (note: PastNote): HTMLElement[] => note.improvements.map((i) => h('span', { class: `came-of ${i.result} ${i.skill}` }, outcomeOf(i)));

/** A dancer's old notes, newest first, folded away until they are wanted. */
export function pastNotes(notes: readonly PastNote[] | undefined, key: string): HTMLElement | null {
  if (!notes?.length) return null;
  return h(
    'details',
    { class: 'past-notes' },
    h('summary', { 'data-key': key }, `Past notes (${notes.length})`),
    h(
      'ul',
      {},
      [...notes].reverse().map((note) =>
        h('li', {}, h('p', { class: 'past-when' }, `Rehearsal ${note.rehearsal}`, note.verdict && h('b', { class: `verdict ${note.verdict}` }, VERDICT_NAMES[note.verdict])), note.text && h('p', { class: 'note-text' }, note.text), note.improvements.length > 0 && h('p', { class: 'came-of-list' }, outcomeTags(note))),
      ),
    ),
  );
}
