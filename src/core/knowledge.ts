import { activeGroup, dancersIn, type GroupWork } from './groups';
import type { Missed } from './mischief';
import type { GameState } from './progression';
import type { Student } from './types';

/** What there is to learn: the moves in order, and the pose at the end. The music changes nothing. */
export interface Dance {
  moves: string[];
  ending: string;
}

/**
 * A dance that has been rehearsed, and the ids of everyone who was there for it. Someone who missed part of it has just
 * the moves they know, in order, and an empty ending if that is what they missed.
 */
export interface KnownDance extends Dance {
  by: string[];
}

/** Which parts of one dance a dancer knows. */
export interface Knowledge {
  /** One for each move, in order. */
  moves: boolean[];
  ending: boolean;
}

export const danceOf = ({ routine, ending }: Pick<GroupWork, 'routine' | 'ending'>): Dance => ({ moves: routine, ending });

const sameDance = (a: Dance, b: Dance) => a.ending === b.ending && a.moves.length === b.moves.length && a.moves.every((m, i) => m === b.moves[i]);

/** Which moves of a dance also come in another one, in the same order. The rest are new or have been moved. */
function shared(moves: readonly string[], other: readonly string[]): boolean[] {
  // The longest run of moves the two have in common, counted from each pair of positions to the end.
  const longest = Array.from({ length: moves.length + 1 }, () => new Array<number>(other.length + 1).fill(0));
  for (let i = moves.length - 1; i >= 0; i--) {
    for (let j = other.length - 1; j >= 0; j--) {
      longest[i][j] = moves[i] === other[j] ? longest[i + 1][j + 1] + 1 : Math.max(longest[i + 1][j], longest[i][j + 1]);
    }
  }
  const found = moves.map(() => false);
  for (let i = 0, j = 0; i < moves.length && j < other.length; ) {
    if (moves[i] === other[j]) {
      found[i++] = true;
      j++;
    } else if (longest[i + 1][j] >= longest[i][j + 1]) i++;
    else j++;
  }
  return found;
}

/**
 * What each dancer knows of a dance. It is compared with the closest dance they have learned, so when part of a dance
 * changes only that part is new to them.
 */
export function knowledgeOf(state: Pick<GameState, 'dances'>, dance: Dance, dancers: readonly Pick<Student, 'id'>[]): Knowledge[] {
  const learned = state.dances.map((known) => {
    const moves = shared(dance.moves, known.moves);
    const ending = known.ending === dance.ending;
    return { by: known.by, moves, ending, worth: moves.filter(Boolean).length + (ending ? 0.5 : 0) };
  });
  return dancers.map(({ id }) => {
    let best: Knowledge & { worth: number } = { moves: dance.moves.map(() => false), ending: false, worth: 0 };
    for (const known of learned) if (known.worth > best.worth && known.moves.some(Boolean) && known.by.includes(id)) best = known;
    return { moves: best.moves, ending: best.ending };
  });
}

/** What each dancer in a group, the active one by default, knows of its current routine. */
export const groupKnowledge = (state: GameState, group: GroupWork = activeGroup(state)): Knowledge[] => knowledgeOf(state, danceOf(group), dancersIn(state, group));

export const knowsAll = (k: Knowledge): boolean => k.ending && k.moves.every(Boolean);
export const knowsNothing = (k: Knowledge): boolean => !k.moves.some(Boolean);

/** Teaches a dance to some dancers. They keep every dance they knew before. */
export function learn(dances: readonly KnownDance[], dance: Dance, ids: readonly string[]): KnownDance[] {
  if (!dance.moves.length || !ids.length) return [...dances];
  const known = dances.find((d) => sameDance(d, dance));
  if (!known) return [...dances, { moves: [...dance.moves], ending: dance.ending, by: [...ids] }];
  return dances.map((d) => (d === known ? { ...d, by: [...new Set([...d.by, ...ids])] } : d));
}

/** Teaches a dance to everyone who rehearsed it. Those who missed part of it learn the rest, on top of what they knew. */
export function learnMost(dances: readonly KnownDance[], dance: Dance, ids: readonly string[], missed: Readonly<Record<string, Missed>>): KnownDance[] {
  const before = knowledgeOf({ dances: [...dances] }, dance, ids.map((id) => ({ id })));
  const partly = ids.flatMap((id, i) => {
    const gap = missed[id];
    if (!gap) return [];
    const moves = dance.moves.map((_, at) => before[i].moves[at] || !gap.moves.includes(at));
    const ending = before[i].ending || !gap.ending;
    return moves.every(Boolean) && ending ? [] : [{ id, part: { moves: dance.moves.filter((_, at) => moves[at]), ending: ending ? dance.ending : '' } }];
  });
  const all = learn(dances, dance, ids.filter((id) => !partly.some((p) => p.id === id)));
  return partly.reduce((known, { id, part }) => learn(known, part, [id]), all);
}

/** Drops someone who has left the studio, and any dance that nobody is left to remember. */
export const forget = (dances: readonly KnownDance[], id: string): KnownDance[] => dances.map((d) => ({ ...d, by: d.by.filter((other) => other !== id) })).filter((d) => d.by.length);
