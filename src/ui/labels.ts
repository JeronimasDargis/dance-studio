import type { TimingGrade } from '../core/timing';
import type { Medal, MoveType, Outcome, Skill } from '../core/types';

export const TYPE_NAMES: Record<MoveType, string> = { turn: 'Turns', leap: 'Leaps', jump: 'Jumps', step: 'Steps' };
export const SKILL_NAMES: Record<Skill, string> = { turn: 'Turns', leap: 'Leaps', jump: 'Jumps', timing: 'Timing' };
export const TIMING_NAMES: Record<TimingGrade, string> = { early: 'Early', on: 'On the beat', late: 'Late' };
export const TYPE_NOTES: Record<MoveType, string> = {
  turn: 'On the spot or along a line',
  leap: 'Travelling through the air',
  jump: 'Straight up and down',
  step: 'Grounded, and all timing',
};
export const OUTCOME_NAMES: Record<Outcome, string> = { clean: 'Clean', wobble: 'Wobble', stumble: 'Stumble', fall: 'Fall' };
export const OUTCOME_MARKS: Record<Outcome, string> = { clean: '✓', wobble: '~', stumble: '!', fall: '✕' };
/** Someone who does not know the move. It comes on top of any mistake they make. */
export const CONFUSED_NAME = 'Confused';
export const CONFUSED_MARK = '?';
export const MEDAL_NAMES: Record<Medal, string> = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze' };
