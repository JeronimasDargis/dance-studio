import { STUDENTS } from '../data/students';
import { MAX_XP, type GameState } from './progression';
import { MAX_ROUTINE } from './routine';
import { MOVE_TYPES, type Medal, type Student } from './types';

export const SAVE_KEY = 'dance-studio-save';
const VERSION = 1;
export const STARTING_MONEY = 120;

export function newGame(seed: number): GameState {
  return {
    money: STARTING_MONEY,
    students: STUDENTS.map((s) => ({ id: s.id, xp: { ...s.startingXp } })),
    routine: [],
    medals: {},
    seed: seed >>> 0,
    competitionsDanced: 0,
    rehearsalsDanced: 0,
  };
}

export function serialise(state: GameState): string {
  return JSON.stringify({ version: VERSION, ...state });
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const count = (v: unknown, fallback: number, max = Number.MAX_SAFE_INTEGER) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : fallback;

/**
 * Reads a save. Anything missing or damaged falls back to its starting value, and
 * moves that no longer exist are dropped. Returns null if it is not a save at all.
 */
export function parseSave(text: string | null, knownMoves: ReadonlySet<string>): GameState | null {
  if (!text) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(raw) || raw.version !== VERSION) return null;
  const fresh = newGame(count(raw.seed, 1));
  const savedStudents = Array.isArray(raw.students) ? raw.students.filter(isObject) : [];
  const students = fresh.students.map((student): Student => {
    const saved = savedStudents.find((s) => s.id === student.id);
    const xp = isObject(saved?.xp) ? saved.xp : {};
    const read = { ...student.xp };
    for (const type of MOVE_TYPES) read[type] = count(xp[type], student.xp[type], MAX_XP);
    return { id: student.id, xp: read };
  });
  const medals: Record<string, Medal> = {};
  if (isObject(raw.medals)) {
    for (const [id, medal] of Object.entries(raw.medals)) {
      if (medal === 'gold' || medal === 'silver' || medal === 'bronze') medals[id] = medal;
    }
  }
  return {
    money: count(raw.money, fresh.money),
    students,
    routine: (Array.isArray(raw.routine) ? raw.routine : [])
      .filter((id): id is string => typeof id === 'string' && knownMoves.has(id))
      .slice(0, MAX_ROUTINE),
    medals,
    seed: fresh.seed,
    competitionsDanced: count(raw.competitionsDanced, 0),
    rehearsalsDanced: count(raw.rehearsalsDanced, 0),
  };
}
