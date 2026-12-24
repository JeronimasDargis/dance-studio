import type { Medal, MoveType, Outcome } from '../core/types';

export const TYPE_NAMES: Record<MoveType, string> = { turn: 'Turns', leap: 'Leaps', jump: 'Jumps' };
export const TYPE_NOTES: Record<MoveType, string> = {
  turn: 'Spinning on the spot or along a line',
  leap: 'Travelling through the air',
  jump: 'Straight up and down',
};
export const OUTCOME_NAMES: Record<Outcome, string> = { clean: 'Clean', wobble: 'Wobble', stumble: 'Stumble', fall: 'Fall' };
export const OUTCOME_MARKS: Record<Outcome, string> = { clean: '✓', wobble: '~', stumble: '!', fall: '✕' };
export const MEDAL_NAMES: Record<Medal, string> = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze' };
