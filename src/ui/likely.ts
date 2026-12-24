import { hasRoom } from '../core/routine';
import { likelyScore } from '../core/scoring';
import { TRICK_TYPES, type Student } from '../core/types';
import { getMove, MOVES, typeOf } from '../data/moves';

/** Stands in for the player's routine until they make one: the easiest moves that fill every place. */
const SIMPLE_ROUTINE = [...MOVES]
  .sort((a, b) => a.difficulty - b.difficulty || TRICK_TYPES.indexOf(a.type as never) - TRICK_TYPES.indexOf(b.type as never))
  .reduce<typeof MOVES[number][]>((routine, move) => (hasRoom(routine.map((m) => m.id), move.type, typeOf) ? [...routine, move] : routine), []);

/** What dancers would score on average with a routine, or with a simple one if it has no moves yet. */
export const likelyWith = (routine: readonly string[], students: readonly Student[]) => likelyScore(routine.length ? routine.map(getMove) : SIMPLE_ROUTINE, students);
