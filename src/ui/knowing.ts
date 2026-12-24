import { knowsAll, knowsNothing, type Knowledge } from '../core/knowledge';
import { plural } from './dom';

/** What is new to one dancer, in a few words. */
export function whatIsNew(k: Knowledge): string {
  if (knowsAll(k)) return 'Knows the dance';
  if (knowsNothing(k)) return 'New to the dance';
  const moves = k.moves.filter((known) => !known).length;
  return `New to ${[moves && plural(moves, 'move'), !k.ending && 'the ending'].filter(Boolean).join(' and ')}`;
}

/** Such as "Felix, Mei and 2 others". */
export function listNames(names: readonly string[], most = 3): string {
  const shown = names.length > most ? [...names.slice(0, most - 1), `${names.length - most + 1} others`] : names;
  return shown.length < 2 ? (shown[0] ?? '') : `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}`;
}

/** Says who does not know a dance, or that everyone does. */
export function whoKnows(names: readonly string[], knowledge: readonly Knowledge[]): string {
  const lost = knowledge.flatMap((k, i) => (knowsAll(k) ? [] : [i]));
  if (!lost.length) return names.length === 1 ? `${names[0]} knows this dance.` : 'Everyone knows this dance.';
  const nothing = lost.every((i) => knowsNothing(knowledge[i]));
  if (lost.length === names.length && names.length > 1) return nothing ? 'Nobody knows this dance yet.' : 'Part of this dance is new to everyone.';
  return `${listNames(lost.map((i) => names[i]))} ${lost.length === 1 ? 'does' : 'do'} not know ${nothing ? 'this dance' : 'all of this dance'} yet.`;
}
