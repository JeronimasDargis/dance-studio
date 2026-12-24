import { describe, expect, it } from 'vitest';
import secondSave from './fixtures/save-v2.json?raw';
import { absenceChances, correctRegister, fillRegister, finishRehearsal, markDancer, openRegister, unmarked, whoIsAway, whoIsHere, wrongMarks } from '../src/core/attendance';
import { chooseGroup, createGroup, dancersIn, MAIN, MAX_IN_GROUP } from '../src/core/groups';
import { danceOf, groupKnowledge, knowledgeOf, knowsAll, knowsNothing, learn } from '../src/core/knowledge';
import { settleCompetition, xpForLevel, type GameState } from '../src/core/progression';
import { mixSeed } from '../src/core/rng';
import { DEFAULT_ENDING } from '../src/core/routine';
import { newGame, parseSave, serialise } from '../src/core/save';
import { loadRoutine, saveRoutine } from '../src/core/savedRoutines';
import { CONFUSED_LATE, judgePerformance, likelyScore, OUTCOME_SHARE } from '../src/core/scoring';
import { dismiss, hire, swapPlaces } from '../src/core/team';
import { WORST_TIMING } from '../src/core/timing';
import { OUTCOMES, type Student } from '../src/core/types';
import { COMPETITIONS } from '../src/data/competitions';
import { ENDING_IDS } from '../src/data/endings';
import { getMove, MOVE_KINDS } from '../src/data/moves';
import { TRACK_IDS } from '../src/music/tracks';

const load = (text: string) => parseSave(text, MOVE_KINDS, ENDING_IDS, TRACK_IDS)!;
const MOVES = ['soutenu', 'pas-de-chat', 'saute', 'grapevine', 'pirouette', 'grand-jete'];
const studio = (seed = 1, moves = MOVES): GameState => ({ ...newGame(seed), routine: moves });
const ids = (n: number) => Array.from({ length: n }, (_, i) => `recruit-${i}`);
const knowing = (state: GameState) => dancersIn(state).filter((_, i) => knowsAll(groupKnowledge(state)[i])).map((s) => s.id);
/** Takes the register and dances to the end. */
const rehearse = (state: GameState) => finishRehearsal(fillRegister(openRegister(state)));
/** A studio whose next rehearsal has this many away. */
const withAway = (count: number, moves = MOVES) => {
  for (let seed = 1; ; seed++) if (openRegister(studio(seed, moves)).register!.away.length === count) return studio(seed, moves);
};

describe('learning a dance', () => {
  it('starts with nobody knowing anything', () => {
    expect(groupKnowledge(studio()).every((k) => knowsNothing(k) && !k.ending)).toBe(true);
  });

  it('teaches everyone who was there, and those who were away once they come', () => {
    let state = withAway(1);
    const [absent] = openRegister(state).register!.away;
    state = rehearse(state);
    expect(knowing(state)).toEqual(state.students.map((s) => s.id).filter((id) => id !== absent));
    expect(knowsNothing(groupKnowledge(state)[state.students.findIndex((s) => s.id === absent)])).toBe(true);
    for (let i = 0; i < 20 && knowing(state).length < 4; i++) state = rehearse(state);
    expect(knowing(state)).toHaveLength(4);
  });

  it('makes only what is new or changed unfamiliar', () => {
    const state = { ...studio(), dances: learn([], danceOf(studio()), ['mei']) };
    const known = (moves: string[], ending = DEFAULT_ENDING) => knowledgeOf(state, { moves, ending }, [{ id: 'mei' }])[0];
    const swapped = [...MOVES];
    swapped[2] = 'charleston';
    expect(known(swapped)).toEqual({ moves: [true, true, false, true, true, true], ending: true });
    expect(known(['charleston', ...MOVES]).moves).toEqual([false, ...MOVES.map(() => true)]);
    expect(known(MOVES.slice(1)).moves).toEqual(MOVES.slice(1).map(() => true));
    expect(known([MOVES[5], ...MOVES.slice(0, 5)]).moves).toEqual([false, true, true, true, true, true]);
    expect(known([...MOVES, MOVES[0]]).moves.filter((k) => !k)).toHaveLength(1);
    expect(known(MOVES, 'layback')).toEqual({ moves: MOVES.map(() => true), ending: false });
    expect(knowsNothing(known(['charleston']))).toBe(true);
    // The pose alone is not worth knowing: it belongs to a dance.
    expect(known(['charleston']).ending).toBe(false);
  });

  it('does not count music, places or the name of a routine as a change', () => {
    let state = studio();
    state = { ...state, dances: learn([], danceOf(state), state.students.map((s) => s.id)) };
    state = saveRoutine(swapPlaces({ ...state, track: [...TRACK_IDS].at(-1)! }, 0, 2), 'Opening');
    expect(knowing(state)).toHaveLength(4);
  });

  it('remembers old dances, and compares with the closest one', () => {
    const other = ['fouettes', 'saute', 'grand-jete'];
    let state = { ...studio(), dances: learn(learn([], danceOf(studio()), ['mei']), { moves: other, ending: 'layback' }, ['mei']) };
    expect(knowsAll(knowledgeOf(state, danceOf(state), [{ id: 'mei' }])[0])).toBe(true);
    state = { ...state, routine: other, ending: 'layback' };
    expect(knowing(state)).toEqual(['mei']);
  });

  it('carries over between groups that dance the same routine', () => {
    let state = saveRoutine(studio(), 'Opening');
    state = { ...state, dances: learn([], danceOf(state), ['amara', 'mei']) };
    state = createGroup(state, 'Duet', ['mei', 'felix']);
    expect(knowing(state)).toEqual(['mei']);
    state = loadRoutine({ ...state, groups: state.groups.map((g) => ({ ...g, routine: ['charleston'] })) }, 'Opening');
    expect(knowing(state)).toEqual(['mei']);
    // Learned in the duet, known in the main group.
    state = chooseGroup({ ...state, dances: learn(state.dances, danceOf(state.groups[0]), ['felix']) }, MAIN);
    expect(knowing(state)).toEqual(['amara', 'felix', 'mei']);
  });

  it('gives a new hire everything to learn, and forgets whoever leaves', () => {
    let state: GameState = { ...studio(), money: 1e6 };
    state = hire({ ...state, dances: learn([], danceOf(state), state.students.map((s) => s.id)) });
    const hired = state.students.at(-1)!.id;
    expect(knowing(state)).toEqual(state.students.map((s) => s.id).filter((id) => id !== hired));
    state = rehearse(rehearse(state));
    state = dismiss(state, 'mei');
    expect(JSON.stringify([state.dances, state.attendance])).not.toContain('mei');
    const alone = { ...studio(), dances: learn([], danceOf(studio()), ['mei']) };
    expect(dismiss(alone, 'mei').dances).toEqual([]);
  });

  it('is not taught by competing', () => {
    const state = studio();
    const result = judgePerformance(MOVES.map(getMove), state.students, 5, groupKnowledge(state));
    const { state: after } = settleCompetition(state, COMPETITIONS[0], result);
    expect(after.dances).toEqual([]);
    expect(after.attendance).toEqual({});
  });
});

describe('who is away', () => {
  it('is usually nobody, sometimes one or two, and never the whole group', () => {
    for (let size = 1; size <= MAX_IN_GROUP; size++) {
      const counts = [0, 0, 0];
      for (let n = 0; n < 6000; n++) {
        const away = whoIsAway(mixSeed(n, 11), n % 40, ids(size));
        counts[away.length]++;
        expect(new Set(away).size).toBe(away.length);
      }
      const { one, two } = absenceChances(size);
      expect(counts[1] / 6000).toBeCloseTo(one, 1);
      expect(counts[2] / 6000).toBeCloseTo(two, 1);
      expect(counts[0] / 6000).toBeGreaterThan(0.5);
      if (size === 1) expect(counts[0]).toBe(6000);
      if (size < 4) expect(counts[2]).toBe(0);
    }
  });

  it('picks on nobody', () => {
    const missed = new Map(ids(6).map((id) => [id, 0]));
    for (let n = 0; n < 12000; n++) for (const id of whoIsAway(mixSeed(n, 5), 0, ids(6))) missed.set(id, missed.get(id)! + 1);
    const counts = [...missed.values()];
    expect(Math.max(...counts) / Math.min(...counts)).toBeLessThan(1.25);
  });

  it('is settled before the register opens: loading, backing out and marking change nothing', () => {
    const state = openRegister(withAway(2));
    const { away } = state.register!;
    expect(openRegister(load(serialise(state))).register!.away).toEqual(away);
    expect(openRegister({ ...state, register: null }).register!.away).toEqual(away);
    expect(openRegister({ ...state, rehearsalsDanced: 9, competitionsDanced: 9 }).register!.away).toEqual(away);
    const marked = markDancer(state, away[0], 'here');
    expect(marked.register!.away).toEqual(away);
    expect(whoIsHere(marked)).toEqual(whoIsHere(state));
    expect(openRegister(rehearse(state)).register!.marks).toEqual({});
  });
});

describe('the register', () => {
  it('fills in the rest correctly and leaves earlier marks alone', () => {
    const state = openRegister(withAway(1));
    const [absent] = state.register!.away;
    expect(unmarked(state)).toHaveLength(4);
    const filled = fillRegister(markDancer(state, absent, 'here'));
    expect(unmarked(filled)).toEqual([]);
    expect(wrongMarks(filled)).toEqual([absent]);
    const right = correctRegister(filled);
    expect(wrongMarks(right)).toEqual([]);
    expect(right.register!.marks[absent]).toBe('away');
    expect(wrongMarks(fillRegister(markDancer(state, whoIsHere(state)[0].id, 'away')))).toEqual([whoIsHere(state)[0].id]);
  });

  it('keeps the marks when it is put off, but not for another group', () => {
    let state = markDancer(openRegister(studio()), 'mei', 'here');
    expect(openRegister(load(serialise(state))).register!.marks).toEqual({ mei: 'here' });
    state = createGroup(state, 'Duet', ['mei', 'felix']);
    expect(openRegister(state).register).toMatchObject({ group: state.active, marks: {} });
  });

  it('keeps a record for each dancer, only once the rehearsal is finished', () => {
    const state = fillRegister(openRegister(withAway(1)));
    const [absent] = state.register!.away;
    expect(state.attendance).toEqual({});
    const after = finishRehearsal(state);
    for (const { id } of state.students) expect(after.attendance[id]).toEqual(id === absent ? { attended: 0, missed: 1 } : { attended: 1, missed: 0 });
    expect(after.register).toBeNull();
    expect(after.rehearsalsFinished).toBe(1);
    expect(finishRehearsal(after)).toBe(after);
  });

  it('leaves money, experience and medals as they were', () => {
    const state = withAway(1);
    const after = rehearse(state);
    expect([after.money, after.students, after.medals, after.competitionsDanced]).toEqual([state.money, state.students, state.medals, state.competitionsDanced]);
  });
});

describe('confusion and the score', () => {
  const team = (level: number, size = 4): Student[] => ids(size).map((id) => ({ id, xp: { turn: xpForLevel(level), leap: xpForLevel(level), jump: xpForLevel(level), timing: xpForLevel(level) } }));
  const routine = MOVES.map(getMove);
  const all = (known: boolean) => ({ moves: MOVES.map(() => known), ending: known });
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

  it('changes nothing for a team that knows the dance', () => {
    for (let seed = 0; seed < 50; seed++) {
      const result = judgePerformance(routine, team(6), seed, team(6).map(() => all(true)));
      expect(result).toEqual(judgePerformance(routine, team(6), seed));
      expect(result.confusionCost).toBe(0);
    }
  });

  it('leaves the others exactly as they would have been', () => {
    const knowledge = [all(true), all(false), all(true), all(true)];
    for (let seed = 0; seed < 50; seed++) {
      const usual = judgePerformance(routine, team(6), seed);
      const now = judgePerformance(routine, team(6), seed, knowledge);
      now.moves.forEach((m, i) => {
        expect(m.confused).toEqual([false, true, false, false]);
        for (const d of [0, 2, 3]) expect([m.outcomes[d], m.timing[d], m.points[d]]).toEqual([usual.moves[i].outcomes[d], usual.moves[i].timing[d], usual.moves[i].points[d]]);
        expect(OUTCOME_SHARE[m.outcomes[1]]).toBeLessThanOrEqual(OUTCOME_SHARE[usual.moves[i].outcomes[1]]);
      });
    }
  });

  it('is later than anyone who knows the dance ever is', () => {
    expect(CONFUSED_LATE[0]).toBeGreaterThan(WORST_TIMING + 0.2);
    const result = judgePerformance(routine, team(1), 3, team(1).map(() => all(false)));
    for (const t of [...result.moves.flatMap((m) => m.timing), ...result.endingTiming]) {
      expect(t).toBeGreaterThanOrEqual(CONFUSED_LATE[0]);
      expect(t).toBeLessThanOrEqual(CONFUSED_LATE[1]);
    }
  });

  it.each([1, 4, 10, 15])('costs a group of %i points at every level, and more the fewer who know it', (size) => {
    for (const level of [1, 6, 12, 20]) {
      const dancers = team(level, size);
      const score = (lost: number) => mean(Array.from({ length: 300 }, (_, seed) => judgePerformance(routine, dancers, seed, dancers.map((_, i) => all(i >= lost))).score));
      expect(score(1)).toBeLessThan(score(0));
      expect(score(size) / score(0)).toBeLessThan(0.7);
      expect(score(size)).toBeGreaterThan(0);
    }
  });

  it('only counts the moves that are new', () => {
    const knowledge = team(8).map(() => ({ moves: MOVES.map((_, i) => i !== 2), ending: false }));
    const result = judgePerformance(routine, team(8), 4, knowledge);
    expect(result.moves.map((m) => m.confused[0])).toEqual(MOVES.map((_, i) => i === 2));
    expect(result.endingConfused).toEqual([true, true, true, true]);
    expect(result.moves[4].outcomes).toEqual(judgePerformance(routine, team(8), 4).moves[4].outcomes);
  });

  it('can be predicted, and says what it cost', () => {
    const dancers = team(8);
    const knowledge = [all(false), all(true), all(true), all(false)];
    const results = Array.from({ length: 1500 }, (_, seed) => judgePerformance(routine, dancers, seed, knowledge));
    const usual = mean(Array.from({ length: 1500 }, (_, seed) => judgePerformance(routine, dancers, seed).score));
    const score = mean(results.map((r) => r.score));
    expect(Math.abs(score / likelyScore(routine, dancers, knowledge) - 1)).toBeLessThan(0.04);
    expect(Math.abs(mean(results.map((r) => r.confusionCost)) / (usual - score) - 1)).toBeLessThan(0.1);
  });

  it('makes more mistakes', () => {
    const slips = (known: boolean) => Array.from({ length: 200 }, (_, seed) => judgePerformance(routine, team(8), seed, team(8).map(() => all(known)))).flatMap((r) => r.moves.flatMap((m) => m.outcomes)).filter((o) => o !== OUTCOMES[0]).length;
    expect(slips(false)).toBeGreaterThan(slips(true) * 1.3);
  });
});

describe('saving dances and registers', () => {
  it('survives a round trip, halfway through a register too', () => {
    let state = rehearse(withAway(1));
    state = markDancer(openRegister({ ...state, routine: ['charleston', 'fouettes'] }), 'mei', 'here');
    expect(load(serialise(state))).toEqual(state);
  });

  it('has everyone in an older save knowing the current and saved routines', () => {
    const old = load(secondSave);
    expect(old.savedRoutines).toHaveLength(2);
    expect(knowing(old)).toHaveLength(old.students.length);
    for (const { name } of old.savedRoutines) expect(knowing(loadRoutine(old, name))).toHaveLength(old.students.length);
    expect(knowsAll(knowledgeOf(old, { moves: ['charleston'], ending: DEFAULT_ENDING }, old.students)[0])).toBe(false);
  });

  it('does the same for a save from before attendance, with its groups', () => {
    const { dances: _, attendance: __, register: ___, rehearsalsFinished: ____, ...before } = createGroup(hire({ ...studio(), money: 1e6 }), 'Duet', ['mei', 'felix']);
    before.groups = before.groups.map((g) => ({ ...g, routine: ['charleston', 'fouettes'] }));
    const state = load(JSON.stringify({ version: 4, ...before }));
    expect(knowing(state)).toEqual(['felix', 'mei']);
    expect(knowing(chooseGroup(state, MAIN))).toHaveLength(5);
    expect(state).toMatchObject({ attendance: {}, register: null, rehearsalsFinished: 0 });
    // A save that has dances is taken at its word, even when there are none.
    expect(knowing(load(serialise(studio())))).toEqual([]);
  });

  it('repairs damaged ones', () => {
    const read = (extra: object) => load(JSON.stringify({ ...JSON.parse(serialise(studio())), ...extra }));
    expect(read({ dances: [4, {}, { moves: ['nonsense'], by: ['mei'] }, { moves: ['saute'], ending: 'nonsense', by: ['mei', 'mei', 'ghost'] }] }).dances).toEqual([{ moves: ['saute'], ending: DEFAULT_ENDING, by: ['mei'] }]);
    expect(read({ attendance: { mei: { attended: -3, missed: 'x' }, ghost: { attended: 1, missed: 1 }, felix: 7 } }).attendance).toEqual({ mei: { attended: 0, missed: 0 } });
    expect(read({ register: { group: 'gone', away: [], marks: {} } }).register).toBeNull();
    expect(read({ register: { group: MAIN, away: studio().lineUp, marks: {} } }).register).toBeNull();
    expect(read({ register: { group: MAIN, away: ['ghost', 'mei'], marks: { mei: 'late', felix: 'here', ghost: 'here' } } }).register).toEqual({ group: MAIN, away: ['mei'], marks: { felix: 'here' } });
  });
});
