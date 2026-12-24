export const MOVE_TYPES = ['turn', 'leap', 'jump'] as const;
export type MoveType = (typeof MOVE_TYPES)[number];

/** What the rules need to know about a move. The animation lives beside it in src/data/moves. */
export interface MoveRules {
  id: string;
  name: string;
  type: MoveType;
  /** 1 (easy) to 10 (very hard). */
  difficulty: number;
  /** Length in beats. */
  beats: number;
}

export const OUTCOMES = ['clean', 'wobble', 'stumble', 'fall'] as const;
export type Outcome = (typeof OUTCOMES)[number];

/** Experience points in each kind of move. Levels are worked out from these. */
export type SkillXp = Record<MoveType, number>;

export interface Student {
  id: string;
  xp: SkillXp;
}

export type Medal = 'gold' | 'silver' | 'bronze';

export interface Competition {
  id: string;
  name: string;
  blurb: string;
  entryFee: number;
  /** Team score needed for each medal. */
  targets: Record<Medal, number>;
  /** Prize money. `entry` is paid to every team that finishes without a medal. */
  prizes: Record<Medal | 'entry', number>;
  /** Multiplies the experience earned. */
  xpFactor: number;
}
