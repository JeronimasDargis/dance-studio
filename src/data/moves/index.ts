import { makeClip, type Clip } from '../../dance/clip';
import type { MoveType } from '../../core/types';
import { JUMPS } from './jumps';
import { LEAPS } from './leaps';
import { STEPS } from './steps';
import { TURNS } from './turns';
import type { MoveDefinition } from './types';

export type { MoveDefinition } from './types';

export const MOVES: readonly MoveDefinition[] = [...TURNS, ...LEAPS, ...JUMPS, ...STEPS];

const byId = new Map(MOVES.map((m) => [m.id, m]));
/** Every move there is, for checking saves. */
export const MOVE_KINDS: ReadonlyMap<string, MoveType> = new Map(MOVES.map((m) => [m.id, m.type]));
export const typeOf = (id: string): MoveType => getMove(id).type;

export function getMove(id: string): MoveDefinition {
  const move = byId.get(id);
  if (!move) throw new Error(`Unknown move: ${id}`);
  return move;
}

const clips = new Map<string, Clip>();
/** The playable animation for a move, built once. */
export function getClip(id: string): Clip {
  let clip = clips.get(id);
  if (!clip) {
    const move = getMove(id);
    clip = makeClip(move.beats, move.animation);
    clips.set(id, clip);
  }
  return clip;
}
