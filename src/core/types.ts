/** The showy moves. Judges want one of each, and each has its own skill. */
export const TRICK_TYPES = ['turn', 'leap', 'jump'] as const;
/** Steps link the tricks together and draw on the timing skill. */
export const MOVE_TYPES = [...TRICK_TYPES, 'step'] as const;
export type MoveType = (typeof MOVE_TYPES)[number];

/** Everything a dancer can train: one skill per kind of trick, and keeping to the beat. */
export const SKILLS = [...TRICK_TYPES, 'timing'] as const;
export type Skill = (typeof SKILLS)[number];
/** The skill that decides how cleanly a kind of move is danced. */
export const skillFor = (type: MoveType): Skill => (type === 'step' ? 'timing' : type);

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

/** Experience points in each skill. Levels are worked out from these. */
export type SkillXp = Record<Skill, number>;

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
  /** Prize money. Teams without a medal are paid nothing. */
  prizes: Record<Medal, number>;
  /** Multiplies the experience earned. */
  xpFactor: number;
}
