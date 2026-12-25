import { findProfile, STUDENTS } from '../data/students';
import { MAIN, MAIN_NAME, MAX_GROUP_NAME, MAX_GROUPS, nameProblem, type Group } from './groups';
import type { Attendance, Register } from './attendance';
import { learn, type KnownDance, type Knowledge } from './knowledge';
import { IMPROVEMENT_RESULTS, MAX_IMPROVEMENTS, MAX_NOTE, MAX_PAST_NOTES, type Draft, type Improvement, type OpenNotes, type PastNote, type Verdict } from './notes';
import { GOOD_FOR, type Missed } from './mischief';
import { cleanName } from './names';
import { MAX_LEVEL, MAX_XP, type GameState, type SavedRoutine } from './progression';
import { addMove, DEFAULT_ENDING, DEFAULT_TRACK } from './routine';
import { findSaved } from './savedRoutines';
import { mendPlaces } from './team';
import { SKILLS, TRICK_TYPES, type Medal, type MoveType, type Skill, type SkillXp, type Student } from './types';

export const SAVE_KEY = 'dance-studio-save';
/** Version 2 added timing and saved routines, version 3 endings, version 4 a choice of music and of who is in the studio. A save with no line-up has everyone standing in the order they joined, which is where they always stood, one with no groups has only the main group, and in one with no dances everyone knows the current and saved routines, which is how it was before they had to be rehearsed. In one with no notes, nobody has had one, and in one from before anybody messed about in class, nobody has promised to stop. Older saves are brought up to date when read. */
const VERSION = 4;
export const STARTING_MONEY = 120;

export function newGame(seed: number): GameState {
  return {
    money: STARTING_MONEY,
    students: STUDENTS.map((s) => ({ id: s.id, xp: { ...s.startingXp } })),
    lineUp: STUDENTS.map((s) => s.id),
    groups: [],
    active: MAIN,
    recruitsMet: 0,
    routine: [],
    ending: DEFAULT_ENDING,
    track: DEFAULT_TRACK,
    routineName: null,
    savedRoutines: [],
    medals: {},
    seed: seed >>> 0,
    competitionsDanced: 0,
    rehearsalsDanced: 0,
    rehearsalsFinished: 0,
    dances: [],
    attendance: {},
    register: null,
    openNotes: null,
    noted: [],
    pastNotes: {},
    goodFor: {},
  };
}

export function serialise(state: GameState): string {
  return JSON.stringify({ version: VERSION, ...state });
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const count = (v: unknown, fallback: number, max = Number.MAX_SAFE_INTEGER) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : fallback;

/**
 * Timing for a dancer saved before the skill existed: three quarters of their average in the
 * other skills, so an experienced team is not sent back to the start.
 */
function startingTiming(xp: SkillXp, least: number): number {
  const average = TRICK_TYPES.reduce((sum, type) => sum + xp[type], 0) / TRICK_TYPES.length;
  return Math.max(least, Math.round(average * 0.75));
}

/**
 * Reads a save. Anything missing or damaged falls back to its starting value, and
 * moves that no longer exist are dropped. A routine with no ending or music gets the default. Returns null if it is not a save at all.
 */
export function parseSave(text: string | null, knownMoves: ReadonlyMap<string, MoveType>, knownEndings: ReadonlySet<string>, knownTracks: ReadonlySet<string>): GameState | null {
  if (!text) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(raw) || ![1, 2, 3, VERSION].includes(raw.version as number)) return null;
  const fresh = newGame(count(raw.seed, 1));
  const savedStudents = Array.isArray(raw.students) ? raw.students.filter(isObject) : [];
  // Until version 4 every team was the first four.
  const four = (raw.version as number) < 4;
  const ids = four ? STUDENTS.map((s) => s.id) : [...new Set(savedStudents.map((s) => String(s.id)))].filter((id) => findProfile(id));
  const readStudent = (id: string): Student => {
    const saved = savedStudents.find((s) => s.id === id);
    const xp = isObject(saved?.xp) ? saved.xp : {};
    const read = { ...findProfile(id)!.startingXp };
    const least = read.timing;
    for (const skill of SKILLS) read[skill] = count(xp[skill], read[skill], MAX_XP);
    if (saved && xp.timing === undefined) read.timing = startingTiming(read, least);
    return { id, xp: read };
  };
  const students = ids.length ? ids.map(readStudent) : fresh.students;
  const medals: Record<string, Medal> = {};
  if (isObject(raw.medals)) {
    for (const [id, medal] of Object.entries(raw.medals)) {
      if (medal === 'gold' || medal === 'silver' || medal === 'bronze') medals[id] = medal;
    }
  }
  const typeOf = (id: string) => knownMoves.get(id)!;
  // Adding them one by one drops any that do not fit.
  const readMoves = (moves: unknown) =>
    (Array.isArray(moves) ? moves : []).filter((id): id is string => typeof id === 'string' && knownMoves.has(id)).reduce<string[]>((kept, id) => addMove(kept, id, typeOf), []);
  const readEnding = (ending: unknown) => (typeof ending === 'string' && knownEndings.has(ending) ? ending : DEFAULT_ENDING);
  const readTrack = (track: unknown) => (typeof track === 'string' && knownTracks.has(track) ? track : DEFAULT_TRACK);
  const savedRoutines: SavedRoutine[] = [];
  for (const entry of Array.isArray(raw.savedRoutines) ? raw.savedRoutines.filter(isObject) : []) {
    const name = cleanName(typeof entry.name === 'string' ? entry.name : '');
    const moves = readMoves(entry.moves);
    if (name && moves.length && !findSaved(savedRoutines, name)) savedRoutines.push({ name, moves, ending: readEnding(entry.ending), track: readTrack(entry.track) });
  }
  const readWork = (work: Record<string, unknown>) => ({
    routine: readMoves(work.routine),
    ending: readEnding(work.ending),
    track: readTrack(work.track),
    routineName: (typeof work.routineName === 'string' && findSaved(savedRoutines, work.routineName)?.name) || null,
  });
  const groups: Group[] = [];
  for (const entry of Array.isArray(raw.groups) ? raw.groups.filter(isObject) : []) {
    const { id } = entry;
    const name = cleanName(typeof entry.name === 'string' ? entry.name : '', MAX_GROUP_NAME);
    const taken = typeof id !== 'string' || id === MAIN || groups.some((g) => g.id === id);
    if (taken || groups.length >= MAX_GROUPS || nameProblem({ ...fresh, groups }, name)) continue;
    groups.push({ id, name, lineUp: mendPlaces(students, entry.lineUp), ...readWork(entry) });
  }
  const present = students.map((s) => s.id);
  // Before there was a line-up, the team was everyone.
  const lineUp = mendPlaces(students, Array.isArray(raw.lineUp) ? raw.lineUp : present);
  const work = readWork(raw);
  const known = (list: unknown) => (Array.isArray(list) ? present.filter((id) => list.includes(id)) : []);
  let dances: KnownDance[] = [];
  if (Array.isArray(raw.dances)) {
    for (const entry of raw.dances.filter(isObject)) dances = learn(dances, { moves: readMoves(entry.moves), ending: entry.ending === '' ? '' : readEnding(entry.ending) }, known(entry.by));
  } else {
    // Before dances had to be rehearsed, everyone knew every routine.
    for (const { moves, ending } of savedRoutines) dances = learn(dances, { moves, ending }, present);
    for (const { routine, ending } of [work, ...groups]) dances = learn(dances, { moves: routine, ending }, present);
  }
  const attendance: Record<string, Attendance> = {};
  for (const id of present) {
    const saved = isObject(raw.attendance) ? raw.attendance[id] : undefined;
    if (isObject(saved)) attendance[id] = { attended: count(saved.attended, 0), missed: count(saved.missed, 0) };
  }
  const readRegister = (saved: unknown): Register | null => {
    const members = isObject(saved) ? (saved.group === MAIN ? lineUp : groups.find((g) => g.id === saved.group)?.lineUp) : undefined;
    if (!isObject(saved) || !members) return null;
    const away = Array.isArray(saved.away) ? members.filter((id) => (saved.away as unknown[]).includes(id)) : [];
    const marks = isObject(saved.marks) ? Object.entries(saved.marks).filter((m): m is [string, 'here' | 'away'] => members.includes(m[0]) && (m[1] === 'here' || m[1] === 'away')) : [];
    return away.length < members.length ? { group: saved.group as string, away, marks: Object.fromEntries(marks) } : null;
  };
  const goodFor: Record<string, number> = {};
  for (const id of present) {
    const left = isObject(raw.goodFor) ? count(raw.goodFor[id], 0, GOOD_FOR + 1) : 0;
    if (left) goodFor[id] = left;
  }
  const readText = (text: unknown) => (typeof text === 'string' ? text.slice(0, MAX_NOTE) : '');
  const readVerdict = (v: unknown): Verdict | null => (v === 'good' || v === 'work' ? v : null);
  const readSkills = (list: unknown): Skill[] => (Array.isArray(list) ? SKILLS.filter((s) => list.includes(s)).slice(0, MAX_IMPROVEMENTS) : []);
  const pastNotes: Record<string, PastNote[]> = {};
  for (const id of present) {
    const saved = isObject(raw.pastNotes) ? raw.pastNotes[id] : undefined;
    if (!Array.isArray(saved) || !saved.length) continue;
    pastNotes[id] = saved.filter(isObject).slice(-MAX_PAST_NOTES).map((note) => ({
      rehearsal: count(note.rehearsal, 0),
      verdict: readVerdict(note.verdict),
      text: readText(note.text),
      improvements: (Array.isArray(note.improvements) ? note.improvements.filter(isObject) : [])
        .filter((i) => SKILLS.includes(i.skill as Skill) && IMPROVEMENT_RESULTS.includes(i.result as Improvement['result']))
        .slice(0, MAX_IMPROVEMENTS)
        .map((i) => ({ skill: i.skill, result: i.result, level: count(i.level, 1, MAX_LEVEL) }) as Improvement),
    }));
  }
  /** Damaged notes are dropped whole: half a rehearsal would not be the one the player saw. */
  const readOpenNotes = (saved: unknown): OpenNotes | null => {
    if (!isObject(saved) || !Array.isArray(saved.moves) || !Array.isArray(saved.cast) || !Array.isArray(saved.knowledge)) return null;
    const moves = readMoves(saved.moves);
    const flags = (v: unknown) => Array.isArray(v) && v.length === moves.length && v.every((x) => typeof x === 'boolean');
    const whole =
      moves.length > 0 && moves.length === saved.moves.length && typeof saved.ending === 'string' && knownEndings.has(saved.ending) &&
      saved.cast.length > 0 && saved.cast.length === saved.knowledge.length &&
      saved.cast.every((s) => isObject(s) && typeof s.id === 'string' && findProfile(s.id) && isObject(s.xp) && SKILLS.every((k) => Number.isFinite((s.xp as SkillXp)[k]))) &&
      saved.knowledge.every((k) => isObject(k) && flags(k.moves) && typeof k.ending === 'boolean');
    if (!whole) return null;
    const cast = saved.cast as Student[];
    const missed: Record<string, Missed> = {};
    for (const { id } of cast) {
      const gap = isObject(saved.missed) ? saved.missed[id] : undefined;
      if (isObject(gap) && Array.isArray(gap.moves)) missed[id] = { moves: moves.flatMap((_, at) => ((gap.moves as unknown[]).includes(at) ? [at] : [])), ending: gap.ending === true };
    }
    const drafts: Record<string, Draft> = {};
    for (const { id } of cast) {
      const draft = isObject(saved.drafts) ? saved.drafts[id] : undefined;
      if (!isObject(draft) || !present.includes(id)) continue;
      const corrected = isObject(draft.corrected) ? draft.corrected : {};
      const text = readText(draft.text);
      drafts[id] = { verdict: readVerdict(draft.verdict), text, skills: text.trim() ? readSkills(draft.skills) : [], corrected: Object.fromEntries(SKILLS.filter((s) => typeof corrected[s] === 'boolean').map((s) => [s, corrected[s] as boolean])) };
    }
    return {
      group: typeof saved.group === 'string' ? saved.group : MAIN,
      groupName: cleanName(typeof saved.groupName === 'string' ? saved.groupName : '', MAX_GROUP_NAME) || MAIN_NAME,
      rehearsal: count(saved.rehearsal, 0),
      moves,
      ending: saved.ending as string,
      cast: cast.map(({ id, xp }) => ({ id, xp: Object.fromEntries(SKILLS.map((k) => [k, count(xp[k], 0, MAX_XP)])) as SkillXp })),
      knowledge: saved.knowledge as Knowledge[],
      away: Array.isArray(saved.away) ? present.filter((id) => (saved.away as unknown[]).includes(id)) : [],
      missed,
      drafts,
    };
  };
  return {
    money: count(raw.money, fresh.money),
    students,
    lineUp,
    groups,
    active: groups.find((g) => g.id === raw.active)?.id ?? MAIN,
    recruitsMet: count(raw.recruitsMet, 0, 999_999),
    ...work,
    savedRoutines,
    medals,
    seed: fresh.seed,
    competitionsDanced: count(raw.competitionsDanced, 0),
    rehearsalsDanced: count(raw.rehearsalsDanced, 0),
    rehearsalsFinished: count(raw.rehearsalsFinished, 0),
    dances,
    attendance,
    register: readRegister(raw.register),
    openNotes: readOpenNotes(raw.openNotes),
    noted: known(raw.noted),
    pastNotes,
    goodFor,
  };
}
