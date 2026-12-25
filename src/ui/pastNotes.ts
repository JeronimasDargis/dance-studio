import type { Improvement, PastNote, Verdict } from '../core/notes';
import { h } from './dom';
import { SKILL_NAMES } from './labels';

export const VERDICT_NAMES: Record<Verdict, string> = { good: 'Doing well', work: 'Needs work' };

/** What came of one improvement, in a few words. */
export function outcomeOf({ skill, result, level }: Improvement): string {
  if (result === 'level') return `${SKILL_NAMES[skill]}: up to level ${level}`;
  return `${SKILL_NAMES[skill]}: ${result === 'later' ? 'not this time' : 'was not a struggle'}`;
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
