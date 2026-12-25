import { describe, expect, it } from 'vitest';
import firstSave from './fixtures/save-v1.json?raw';
import secondSave from './fixtures/save-v2.json?raw';
import { fillRegister, finishRehearsal, openRegister, whoIsHere } from '../src/core/attendance';
import { changeWork, createGroup, dancersIn } from '../src/core/groups';
import { danceOf, knowledgeOf } from '../src/core/knowledge';
import { canHaveNote, changeDraft, finishNotes, MAX_IMPROVEMENTS, oneLevelUp, openNotes, rehearsalResult, rehearsalSeed, slipped, slippedIn, struggles, understood } from '../src/core/notes';
import { MAX_LEVEL, MAX_XP, settleCompetition, skillLevel, xpForLevel, type GameState } from '../src/core/progression';
import { newGame, parseSave, serialise } from '../src/core/save';
import { judgePerformance } from '../src/core/scoring';
import { dismiss, hire } from '../src/core/team';
import { SKILLS, type Skill } from '../src/core/types';
import { COMPETITIONS } from '../src/data/competitions';
import { ENDING_IDS } from '../src/data/endings';
import { getMove, MOVE_KINDS, MOVES } from '../src/data/moves';
import { TRACK_IDS } from '../src/music/tracks';
import { narrate } from '../src/ui/narrate';
import { readNote } from '../src/ui/noteReader';

const load = (text: string) => parseSave(text, MOVE_KINDS, ENDING_IDS, TRACK_IDS)!;
const ROUTINE = ['pirouette', 'fouettes', 'grand-jete', 'calypso', 'toe-touch', 'saute', 'charleston', 'grapevine'];
const studio = (seed = 1): GameState => ({ ...newGame(seed), routine: ROUTINE });
/** Rehearses to the end, as the game does, leaving the notes open. */
function rehearse(state: GameState): GameState {
  const ready = fillRegister(openRegister(state));
  const cast = whoIsHere(ready);
  const n = ready.rehearsalsDanced + 1;
  return finishRehearsal(openNotes({ ...ready, rehearsalsDanced: n }, n, cast, knowledgeOf(ready, danceOf(ready), cast)));
}
const resultOf = (state: GameState) => rehearsalResult(state, state.openNotes!, getMove);
const write = (state: GameState, id: string, skills: Skill[], text = 'x') => changeDraft(state, id, { text, skills });
const finish = (state: GameState) => finishNotes(state, resultOf(state));

describe('reading a note', () => {
  const cases: [string, Skill[]][] = [
    ['Work on your turns', ['turn']],
    ['your TURNS and leaps need work', ['turn', 'leap']],
    ['Pirouettes keep falling over, and you were late', ['turn', 'timing']],
    ['pirouete, grand jete and toe touch', ['turn', 'leap', 'jump']],
    ['Tidy the fouettés', ['turn']],
    ['spining is wobbly', ['turn']],
    ['trun out more in your jupms', ['turn', 'jump']],
    ['bigger leeps please', ['leap']],
    ['rythm!!', ['timing']],
    ['Listen to the music and stay on the beat', ['timing']],
    ['Kick ball change was messy', ['timing']],
    ['Your switch leap fell', ['leap']],
    ['Lovely jumps, but practise your turns', ['turn']],
    ['Great leaps. Your timing needs work', ['timing']],
    ['work on timing, turns, jumps', ['timing', 'turn', 'jump']],
    ['You are nearly there, keep learning. That was tiring', []],
    ['Good attitude this time', []],
    ['smile more', []],
    ['   ', []],
  ];
  it.each(cases)('%s', (text, skills) => expect(readNote(text)).toEqual(skills));

  it('knows every move by name', () => {
    for (const m of MOVES) expect(readNote(`practise the ${m.name}`), m.name).toEqual([m.type === 'step' ? 'timing' : m.type]);
  });

  it('lets the player have the last word, up to three improvements', () => {
    expect(understood('a', ['turn', 'leap'], { turn: false, jump: true })).toEqual(['jump', 'leap']);
    expect(understood('a', [...SKILLS], {})).toHaveLength(MAX_IMPROVEMENTS);
    expect(understood('  ', ['turn'], { leap: true })).toEqual([]);
  });
});

describe('what a note does', () => {
  it('works out the same rehearsal again from what is saved', () => {
    const state = rehearse(studio(3));
    const cast = state.openNotes!.cast;
    const live = judgePerformance(ROUTINE.map(getMove), cast, rehearsalSeed(state, 1), state.openNotes!.knowledge);
    expect(resultOf(load(serialise(state)))).toEqual(live);
  });

  it('raises a skill they struggled with by one level, about four times in five, when all of the note is right', () => {
    let tried = 0;
    let gained = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const state = rehearse(studio(seed));
      const result = resultOf(state);
      const { cast } = state.openNotes!;
      const all = cast.reduce((s, { id }, i) => write(s, id, slippedIn(result, i).slice(0, MAX_IMPROVEMENTS)), state);
      const { state: after, given } = finish(all);
      cast.forEach(({ id, xp }, i) => {
        const now = after.students.find((s) => s.id === id)!.xp;
        for (const skill of SKILLS) if (!slippedIn(result, i).includes(skill)) expect(now[skill]).toBe(xp[skill]);
        for (const { skill, result: came } of given[id]?.improvements ?? []) {
          const struggled = struggles(result, i).includes(skill);
          expect(came === 'small').toBe(!struggled);
          expect(['level', 'later', 'small']).toContain(came);
          expect(now[skill]).toBe(came === 'level' ? oneLevelUp(xp[skill]) : xp[skill]);
          if (struggled) tried++;
          if (came === 'level') gained++;
        }
      });
    }
    expect(tried).toBeGreaterThan(500);
    expect(gained / tried).toBeGreaterThan(0.76);
    expect(gained / tried).toBeLessThan(0.84);
  });

  it('is spoiled by one wrong improvement, says which, and is not spoiled by a small slip', () => {
    const seen = { wrong: 0, small: 0 };
    for (let seed = 1; seed <= 200; seed++) {
      // A dance they know, with one hard move: in a hard one, or while they are lost, they slip at nearly everything.
      const gentle = { ...studio(seed), routine: ['soutenu', 'chasse', 'saute', 'pirouette', 'grapevine'] };
      const state = rehearse({ ...rehearse(gentle), openNotes: null });
      const result = resultOf(state);
      state.openNotes!.cast.forEach(({ id, xp }, i) => {
        const [slips, right] = [slippedIn(result, i), struggles(result, i)];
        for (const skill of right) expect(slips).toContain(skill);
        const never = SKILLS.find((s) => !slips.includes(s));
        const small = slips.find((s) => !right.includes(s));
        const now = (s: GameState) => s.students.find((x) => x.id === id)!.xp;
        const cameOf = (skills: Skill[]) => {
          const { state: after, given } = finish(write(state, id, skills));
          return { xp: now(after), came: Object.fromEntries(given[id].improvements.map((x) => [x.skill, x.result])) };
        };
        if (!right.length) return;
        const alone = cameOf([right[0]]);
        if (never) {
          seen.wrong++;
          expect(cameOf([right[0], never])).toEqual({ xp, came: { [right[0]]: 'spoiled', [never]: 'wrong' } });
        }
        if (small) {
          seen.small++;
          expect(cameOf([small, right[0]])).toEqual({ xp: alone.xp, came: { [small]: 'small', [right[0]]: alone.came[right[0]] } });
        }
      });
    }
    expect(seen.wrong).toBeGreaterThan(100);
    expect(seen.small).toBeGreaterThan(50);
  });

  it('keeps what came of notes from before one could be spoiled', () => {
    const [id] = studio().students.map((s) => s.id);
    const improvements = (['fine', 'wrong', 'spoiled', 'small'] as const).slice(0, 3).map((result, i) => ({ skill: SKILLS[i], result, level: 3 }));
    const state = { ...studio(), pastNotes: { [id]: [{ rehearsal: 1, verdict: null, text: 'x', improvements }] } };
    expect(load(serialise(state)).pastNotes).toEqual(state.pastNotes);
  });

  it('gains exactly one level, keeps progress, and stops at the top', () => {
    for (let level = 1; level < MAX_LEVEL - 1; level++) expect(skillLevel(oneLevelUp(xpForLevel(level) + 10))).toBeGreaterThan(level + 1);
    expect(Math.floor(skillLevel(oneLevelUp(xpForLevel(5) + 59)))).toBe(6);
    expect(oneLevelUp(xpForLevel(MAX_LEVEL - 1) + 50)).toBe(MAX_XP);
    expect(oneLevelUp(MAX_XP)).toBe(MAX_XP);
  });

  it('cannot be changed by loading again, by the order of writing or by what others are told', () => {
    const state = rehearse(studio(5));
    const [a, b] = state.openNotes!.cast.map((s) => s.id);
    const one = finish(write(write(state, a, ['turn', 'leap']), b, ['jump'])).state;
    const other = finish(load(serialise(write(load(serialise(write(state, b, ['jump']))), a, ['turn', 'leap'])))).state;
    expect(other.students).toEqual(one.students);
    const alone = finish(write(state, a, ['leap'])).state;
    expect(alone.students.find((s) => s.id === a)!.xp.leap).toBe(one.students.find((s) => s.id === a)!.xp.leap);
  });

  it('changes nothing for good or needs work alone, and finishing with nothing said is fine', () => {
    const state = rehearse(studio(5));
    const [a] = state.openNotes!.cast.map((s) => s.id);
    const told = finish(changeDraft(state, a, { verdict: 'good' })).state;
    expect(told.students).toEqual(state.students);
    expect(told.noted).toEqual([]);
    expect(told.pastNotes[a]).toMatchObject([{ verdict: 'good', text: '', improvements: [] }]);
    expect(finish(state).state).toEqual({ ...state, openNotes: null });
    expect(finishNotes(told, resultOf(state)).state).toBe(told);
  });

  it('counts only their own skill, never being lost, and says so aloud as it happens', () => {
    let onlyLost = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const state = rehearse(studio(seed));
      const { cast } = state.openNotes!;
      const lost = resultOf(state);
      const known = judgePerformance(ROUTINE.map(getMove), cast, rehearsalSeed(state, 1));
      lost.moves.forEach((m, at) =>
        cast.forEach((_, i) => {
          expect(m.confused[i]).toBe(true);
          expect(m.own[i]).toBe(known.moves[at].outcomes[i]);
          expect(slipped(lost, at, i)).toBe(m.own[i] !== 'clean');
          // The floor never lights under someone who looks clean.
          if (m.own[i] !== 'clean') expect(m.outcomes[i]).not.toBe('clean');
          if (m.outcomes[i] !== 'clean' && m.own[i] === 'clean') {
            onlyLost++;
            expect(narrate(lost, at, cast.map((s) => s.id))).toContain('only from being lost');
          }
        }),
      );
    }
    expect(onlyLost).toBeGreaterThan(50);
  });
});

describe('who can have a note', () => {
  it('is one each until they next compete, whichever group they are in', () => {
    let state = rehearse(createGroup({ ...studio(5) }, 'Duet', ['amara', 'felix']));
    const [a] = state.openNotes!.cast.map((s) => s.id);
    state = finish(write(state, a, ['turn'])).state;
    expect(canHaveNote(state, a)).toBe(false);
    const again = rehearse(state);
    expect(write(again, a, ['leap']).openNotes!.drafts[a]).toMatchObject({ text: '', skills: [] });
    const main = { ...state, active: 'main' };
    const perform = (s: GameState) => settleCompetition(s, COMPETITIONS[0], judgePerformance(ROUTINE.map(getMove), dancersIn(s), 1)).state;
    expect(perform(main).noted).toEqual([]);
    const without = perform(createGroup(main, 'Others', ['mei', 'rowan']));
    expect(without.noted).toEqual([a]);
  });

  it('is only those who were there and are still in the studio', () => {
    let state = studio(1);
    for (let seed = 1; !openRegister(state).register!.away.length; seed++) state = studio(seed);
    state = rehearse(state);
    const [gone] = state.openNotes!.away;
    expect(write(state, gone, ['turn'])).toBe(state);
    const [a, b] = state.openNotes!.cast.map((s) => s.id);
    const before = resultOf(state);
    const left = dismiss(write(write(state, a, ['turn']), b, ['turn']), a);
    // The others' rehearsal is still the one the player saw.
    expect(resultOf(left)).toEqual(before);
    const { given, state: after } = finish(left);
    expect(Object.keys(given)).toEqual([b]);
    expect(after.pastNotes[a]).toBeUndefined();
    expect(finish(rehearse(after)).state.openNotes).toBeNull();
  });
});

describe('saving notes', () => {
  it('survives a round trip halfway through and afterwards, whatever is typed', () => {
    let state = rehearse(hire({ ...studio(5), money: 1e4 }));
    const [a, b] = state.openNotes!.cast.map((s) => s.id);
    state = changeDraft(state, a, { verdict: 'work', text: '<img src=x onerror=alert(1)> "turns" \n & leaps ', skills: ['turn', 'leap'], corrected: { jump: false } });
    state = changeDraft(state, b, { verdict: 'good' });
    expect(load(serialise(state))).toEqual(state);
    const after = finish(state).state;
    expect(load(serialise(after))).toEqual(after);
  });

  it('loads older saves as they were, with everyone able to have a note', () => {
    for (const text of [firstSave, secondSave]) {
      const old = load(text);
      expect(old).toMatchObject({ openNotes: null, noted: [], pastNotes: {} });
      const state = rehearse(changeWork(old, { routine: ROUTINE }));
      for (const { id } of state.openNotes!.cast) expect(canHaveNote(state, id)).toBe(true);
    }
  });

  it('drops damaged notes and keeps the rest of the save', () => {
    const state = write(rehearse(studio(5)), 'mei', ['turn']);
    const raw = JSON.parse(serialise(state));
    const read = (extra: object) => load(JSON.stringify({ ...raw, ...extra }));
    const broken: object[] = [{ moves: ['nonsense'] }, { cast: [] }, { cast: [{ id: 'ghost', xp: {} }] }, { knowledge: [] }, { knowledge: raw.openNotes.knowledge.map(() => ({ moves: [true], ending: true })) }, { ending: 'gone' }];
    for (const change of broken) {
      const loaded = read({ openNotes: { ...raw.openNotes, ...change } });
      expect(loaded.openNotes).toBeNull();
      expect(loaded.students).toEqual(state.students);
    }
    expect(read({ openNotes: { ...raw.openNotes, drafts: { mei: { text: 7, skills: ['fly', 'turn'], verdict: 'awful' }, ghost: {} } } }).openNotes!.drafts).toEqual({ mei: { verdict: null, text: '', skills: [], corrected: {} } });
    expect(read({ noted: ['mei', 'ghost', 3], pastNotes: { ghost: [{}], mei: [4, { rehearsal: 2, verdict: 'good', text: 'hi', improvements: [{ skill: 'fly' }, { skill: 'turn', result: 'level', level: 4 }] }] } })).toMatchObject({ noted: ['mei'], pastNotes: { mei: [{ rehearsal: 2, verdict: 'good', text: 'hi', improvements: [{ skill: 'turn', result: 'level', level: 4 }] }] } });
  });
});
