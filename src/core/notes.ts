import { activeGroup, dancersIn } from './groups';
import type { Knowledge } from './knowledge';
import type { Missed } from './mischief';
import { addXp, MAX_LEVEL, skillLevel, xpForLevel, xpToNext, type GameState } from './progression';
import { createRng, mixSeed } from './rng';
import { judgePerformance, type PerformanceResult } from './scoring';
import { SKILLS, skillFor, type MoveRules, type Skill, type Student } from './types';

export type Verdict = 'good' | 'work';

/** The most improvements one note can ask for. */
export const MAX_IMPROVEMENTS = 3;
export const MAX_NOTE = 300;
/** How many old notes are kept for each dancer. */
export const MAX_PAST_NOTES = 60;
/** How often an improvement works, when the dancer really did struggle with it. */
export const NOTE_WORKS = 0.8;
/** This far off the beat, in beats, is plain to see. */
export const CLEARLY_OFF = 0.25;

/** What the player has said to one dancer so far. */
export interface Draft {
  verdict: Verdict | null;
  text: string;
  /** What the note is understood to be about. */
  skills: Skill[];
  /** What the player added or took off by hand, which outlasts anything they type later. */
  corrected: Partial<Record<Skill, boolean>>;
}

/** A rehearsal danced to the end, whose notes the player has not finished. It holds all it takes to work out again what happened in it. */
export interface OpenNotes {
  /** Id and name of the group that rehearsed. */
  group: string;
  groupName: string;
  /** The rehearsal's own number, which sets its dice and those of the notes. */
  rehearsal: number;
  moves: string[];
  ending: string;
  /** Everyone who was there, with the skills they had, in the order they joined. */
  cast: Student[];
  /** What each of them knew of the dance before it. */
  knowledge: Knowledge[];
  away: string[];
  /** By dancer, what those who messed about, were distracted or were sent out did not dance. */
  missed: Record<string, Missed>;
  drafts: Record<string, Draft>;
}

/**
 * What came of an improvement:
 * - `level`: they went up one, to `level`
 * - `later`: it was right, but did not come this time
 * - `small`: they slipped, but too little to count as struggling, so it changed nothing
 * - `wrong`: they never slipped in it, which spoils the whole note
 * - `spoiled`: it was right, but something else in the note was wrong
 * - `fine`: there was nothing to put right. New notes only say it of a skill that is already at the top; older ones said it of anything they had not struggled with
 */
export const IMPROVEMENT_RESULTS = ['level', 'later', 'small', 'wrong', 'spoiled', 'fine'] as const;
export interface Improvement {
  skill: Skill;
  result: (typeof IMPROVEMENT_RESULTS)[number];
  level: number;
}

export interface PastNote {
  rehearsal: number;
  verdict: Verdict | null;
  text: string;
  improvements: Improvement[];
}

export const EMPTY_DRAFT: Draft = { verdict: null, text: '', skills: [], corrected: {} };

export const rehearsalSeed = (state: Pick<GameState, 'seed'>, rehearsal: number): number => mixSeed(state.seed, 1, rehearsal);

/** Everything that happened in the rehearsal, worked out from the same dice as when it was danced. */
export const rehearsalResult = (state: Pick<GameState, 'seed'>, notes: OpenNotes, moveOf: (id: string) => MoveRules): PerformanceResult =>
  judgePerformance(notes.moves.map(moveOf), notes.cast, rehearsalSeed(state, notes.rehearsal), notes.knowledge, notes.missed);

/** Off the beat for all to see. Someone who is lost is late whatever their timing is like, so there it says nothing. */
export const clearlyOff = (result: PerformanceResult, move: number, dancer: number): boolean => !result.moves[move].confused[dancer] && Math.abs(result.moves[move].timing[dancer]) >= CLEARLY_OFF;

/** Whether a dancer slipped through a lack of skill. A mistake they only made because they did not know the move is not counted. */
export const slipped = (result: PerformanceResult, move: number, dancer: number): boolean => result.moves[move].own[dancer] !== 'clean' || clearlyOff(result, move, dancer);

/**
 * The skills a dancer really struggled with: a stumble or a fall, or two smaller slips. Being off the beat counts towards
 * timing. A slip of their own counts for as much as it looked, even if being lost made it worse, because that is all
 * the player can see.
 */
export function struggles(result: PerformanceResult, dancer: number): Skill[] {
  const slips: Record<Skill, number> = { turn: 0, leap: 0, jump: 0, timing: 0 };
  result.moves.forEach((move, at) => {
    if (move.own[dancer] !== 'clean') slips[skillFor(move.type)] += move.outcomes[dancer] === 'wobble' ? 1 : 2;
    if (clearlyOff(result, at, dancer)) slips.timing += 1;
  });
  return SKILLS.filter((skill) => slips[skill] >= 2);
}

/**
 * The skills a dancer was seen to slip in at all, however little. Asking for one of these is never held against the
 * player. It takes in mistakes that only came from being lost, because those can be seen on stage too.
 */
export function slippedIn(result: PerformanceResult, dancer: number): Skill[] {
  return SKILLS.filter((skill) => result.moves.some((move, at) => (skillFor(move.type) === skill && move.outcomes[dancer] !== 'clean') || (skill === 'timing' && clearlyOff(result, at, dancer))));
}

/** Opens the notes for a rehearsal that has just been danced to the end. Do this before the dancers learn the dance from it. */
export function openNotes(state: GameState, rehearsal: number, cast: readonly Student[], knowledge: readonly Knowledge[], missed: Record<string, Missed> = {}): GameState {
  const { id, name, routine, ending } = activeGroup(state);
  return { ...state, openNotes: { group: id, groupName: name, rehearsal, moves: [...routine], ending, cast: [...cast], knowledge: [...knowledge], away: state.register?.away ?? [], missed, drafts: {} } };
}

/** Whether a dancer can be given a note. Each can have one, and then another once they have next competed. */
export const canHaveNote = (state: GameState, id: string): boolean => !state.noted.includes(id);

/** Everyone from the rehearsal who can still be spoken to: those who have not left the studio since. */
export const spokenTo = (state: GameState): string[] => (state.openNotes?.cast ?? []).map((s) => s.id).filter((id) => state.students.some((s) => s.id === id));

export const draftFor = (state: GameState, id: string): Draft => state.openNotes?.drafts[id] ?? EMPTY_DRAFT;

/** What a note is about: whatever was read in it, as corrected by the player. A blank note is about nothing. */
export function understood(text: string, read: readonly Skill[], corrected: Draft['corrected']): Skill[] {
  if (!text.trim()) return [];
  const chosen = SKILLS.filter((skill) => corrected[skill]);
  return [...chosen, ...read.filter((skill) => corrected[skill] === undefined)].slice(0, MAX_IMPROVEMENTS);
}

export function changeDraft(state: GameState, id: string, change: Partial<Draft>): GameState {
  const notes = state.openNotes;
  if (!notes || !spokenTo(state).includes(id)) return state;
  const draft = { ...draftFor(state, id), ...change };
  if (!canHaveNote(state, id)) Object.assign(draft, { text: '', skills: [], corrected: {} });
  return { ...state, openNotes: { ...notes, drafts: { ...notes.drafts, [id]: draft } } };
}

const numberOf = (id: string) => [...id].reduce((h, c) => mixSeed(h, c.charCodeAt(0)), 11);

/** Experience after going up exactly one level, keeping any progress towards the next. */
export function oneLevelUp(xp: number): number {
  const exact = skillLevel(xp);
  const level = Math.floor(exact) + 1;
  return level >= MAX_LEVEL ? addXp(xpForLevel(MAX_LEVEL), 0) : Math.round(xpForLevel(level) + (exact - Math.floor(exact)) * xpToNext(level));
}

/**
 * Closes the notes for the rehearsal, and the dancers go and work on them. One improvement in a skill the dancer never
 * slipped in spoils the whole note, so it pays to write only what was seen. The dice depend only on the rehearsal, the
 * dancer and the skill, so nothing the player does beforehand can change how they fall.
 */
export function finishNotes(state: GameState, result: PerformanceResult): { state: GameState; given: Record<string, PastNote> } {
  const notes = state.openNotes;
  if (!notes) return { state, given: {} };
  const given: Record<string, PastNote> = {};
  const students = state.students.map((student) => {
    const at = notes.cast.findIndex((s) => s.id === student.id);
    const draft = notes.drafts[student.id];
    if (at < 0 || !draft || (!draft.verdict && !draft.text.trim())) return student;
    const struggled = struggles(result, at);
    const slipped = slippedIn(result, at);
    const spoiled = draft.skills.some((skill) => !slipped.includes(skill));
    const xp = { ...student.xp };
    const improvements = draft.skills.map((skill): Improvement => {
      const works = createRng(mixSeed(state.seed, 5, notes.rehearsal, numberOf(student.id), SKILLS.indexOf(skill)))() < NOTE_WORKS;
      const before = Math.floor(skillLevel(xp[skill]));
      if (!slipped.includes(skill)) return { skill, result: 'wrong', level: before };
      if (!struggled.includes(skill)) return { skill, result: 'small', level: before };
      if (before >= MAX_LEVEL) return { skill, result: 'fine', level: before };
      if (spoiled) return { skill, result: 'spoiled', level: before };
      if (!works) return { skill, result: 'later', level: before };
      xp[skill] = oneLevelUp(xp[skill]);
      return { skill, result: 'level', level: before + 1 };
    });
    given[student.id] = { rehearsal: notes.rehearsal, verdict: draft.verdict, text: draft.text.trim(), improvements };
    return { ...student, xp };
  });
  const pastNotes = { ...state.pastNotes };
  for (const [id, note] of Object.entries(given)) pastNotes[id] = [...(pastNotes[id] ?? []), note].slice(-MAX_PAST_NOTES);
  // A note that asked for nothing leaves them free to have a proper one.
  const noted = [...state.noted, ...Object.keys(given).filter((id) => given[id].improvements.length)];
  return { state: { ...state, students, pastNotes, noted, openNotes: null }, given };
}

/** Those who have just competed can have another note. */
export const refillNotes = (state: GameState): string[] => {
  const danced = dancersIn(state).map((s) => s.id);
  return state.noted.filter((id) => !danced.includes(id));
};

/** Forgets what was said to someone who has left the studio. The rehearsal still happened with them in it. */
export function forgetNotes(state: GameState, id: string): Pick<GameState, 'noted' | 'pastNotes' | 'openNotes'> {
  const { [id]: _, ...pastNotes } = state.pastNotes;
  const { [id]: __, ...drafts } = state.openNotes?.drafts ?? {};
  return { noted: state.noted.filter((other) => other !== id), pastNotes, openNotes: state.openNotes && { ...state.openNotes, drafts } };
}
