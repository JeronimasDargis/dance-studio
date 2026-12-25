import type { GameState } from './progression';
import { createRng, mixSeed } from './rng';

/** Ways to mess about in class. None of them is a mistake, and none is meant unkindly. */
export const KINDS = ['chat', 'faces', 'poke', 'show-off'] as const;
export type MischiefKind = (typeof KINDS)[number];

export interface Mischief {
  dancer: string;
  kind: MischiefKind;
  /** The move they stop dancing in. */
  move: number;
}

/** What one dancer did not dance in a rehearsal, because they were messing about, distracted or sent out. */
export interface Missed {
  /** Positions in the routine. */
  moves: number[];
  ending: boolean;
}

/** Chances that one dancer, and that two, mess about in a rehearsal. Two only ever do in a big class. */
export const ONE = 0.32;
export const TWO = 0.06;
const BIG_CLASS = 8;
/** How many moves they keep it up for if nobody stops them. */
export const MISCHIEF_MOVES = 3;
/** How many more rehearsals someone behaves for once their parent has heard about it. */
export const GOOD_FOR = 3;

const numberOf = (id: string) => [...id].reduce((h, c) => mixSeed(h, c.charCodeAt(0)), 13);

/**
 * Who messes about in a rehearsal, how, and when. Like who is away, it goes by how many rehearsals have been finished,
 * so stopping early or loading the game again changes nothing. Everyone is as likely as anyone else. If the lot falls
 * on someone who has promised to behave, nobody takes their place.
 */
export function mischiefFor(state: Pick<GameState, 'seed' | 'rehearsalsFinished' | 'goodFor'>, ids: readonly string[], moves: number): Mischief[] {
  if (ids.length < 2 || moves < 2) return [];
  const { seed, rehearsalsFinished: rehearsal } = state;
  const rng = createRng(mixSeed(seed, 6, rehearsal));
  const roll = rng();
  const two = ids.length >= BIG_CLASS ? TWO : 0;
  const many = roll < two ? 2 : roll < two + ONE ? 1 : 0;
  const lots = new Map(ids.map((id) => [id, createRng(mixSeed(seed, 7, rehearsal, numberOf(id)))()]));
  const picked = [...ids].sort((a, b) => lots.get(a)! - lots.get(b)!).slice(0, many);
  // Not in the first move, while everyone is settling, nor in the last, which would leave no time to notice.
  const first = moves > 2 ? 1 : 0;
  return picked
    .map((dancer) => ({ dancer, kind: KINDS[Math.floor(rng() * KINDS.length)], move: first + Math.floor(rng() * (moves - 1 - first)) }))
    .filter(({ dancer }) => !state.goodFor[dancer]);
}

/** Their parent knows, so they behave for the rest of this rehearsal and the next few they come to. */
export const promise = (state: GameState, id: string): GameState => ({ ...state, goodFor: { ...state.goodFor, [id]: GOOD_FOR + 1 } });

/** One more rehearsal done, for those who were there. */
export function onePromiseLess(goodFor: Readonly<Record<string, number>>, here: readonly string[]): Record<string, number> {
  return Object.fromEntries(Object.entries(goodFor).map(([id, n]): [string, number] => [id, here.includes(id) ? n - 1 : n]).filter(([, n]) => n > 0));
}
