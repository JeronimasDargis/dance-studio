import { describe, expect, it } from 'vitest';
import oldSave from './fixtures/save-v1.json?raw';
import secondSave from './fixtures/save-v2.json?raw';
import { createRng, mixSeed } from '../src/core/rng';
import { activeGroup, allGroups, changeWork, chooseGroup, createGroup, dancersIn, deleteGroup, editGroup, everyoneInMain, MAIN, MAX_GROUP_NAME, MAX_GROUPS, MAX_IN_GROUP, MAX_STUDIO, nameProblem, notInMain, suggestName } from '../src/core/groups';
import { cleanName, MAX_NAME } from '../src/core/names';
import { deleteRoutine, findSaved, hasUnsavedWork, isChanged, loadRoutine, renameRoutine, saveRoutine } from '../src/core/savedRoutines';
import { expectedTimingShare, MAX_TIMING_CHANGE, ON_BEAT, rollTiming, timingGrade, timingShare, timingSpread, WORST_TIMING } from '../src/core/timing';
import { addMove, DEFAULT_ENDING, DEFAULT_TRACK, hasRoom, MAX_ROUTINE, OPEN_PLACES, placesUsed, removeMove, reorderMove, STEP_PLACES } from '../src/core/routine';
import { newGame, parseSave, serialise } from '../src/core/save';
import {
  addXp, entryProblem, isUnlocked, MAX_LEVEL, MAX_XP, medalFor, settleCompetition, skillLevel, train, trainingCost, TRAINING_XP, xpEarned, xpForLevel,
} from '../src/core/progression';
import { judgePerformance, likelyScore, movePoints, outcomeChances, OUTCOME_SHARE, repeatShare, rollOutcome, sizeMultiplier, teamScore } from '../src/core/scoring';
import { OUTCOMES, SKILLS, type Outcome, type Student } from '../src/core/types';
import { COMPETITIONS } from '../src/data/competitions';
import { ENDING_IDS } from '../src/data/endings';
import { findProfile, recruit, STUDENTS, type StudentProfile } from '../src/data/students';
import { dismiss, hire, hireCost, nextRecruit, swapPlaces, profiles, whoStandsWhere, withNext, withNextTrained } from '../src/core/team';
import { getMove, MOVE_KINDS, MOVES, typeOf } from '../src/data/moves';
import { TRACK_IDS } from '../src/music/tracks';

const team = (level: number, timing = level): Student[] =>
  ['a', 'b', 'c', 'd'].map((id) => ({ id, xp: { turn: xpForLevel(level), leap: xpForLevel(level), jump: xpForLevel(level), timing: xpForLevel(timing) } }));
const routine = ['soutenu', 'pas-de-chat', 'saute', 'pirouette'].map(getMove);

describe('random source', () => {
  it('repeats for the same seed and differs for another', () => {
    const roll = (seed: number) => Array.from({ length: 5 }, createRng(seed));
    expect(roll(7)).toEqual(roll(7));
    expect(roll(7)).not.toEqual(roll(8));
    expect(mixSeed(1, 2)).not.toBe(mixSeed(2, 1));
  });
});

describe('mistakes', () => {
  it('has chances that add up to one for every level and difficulty', () => {
    for (let level = 1; level <= MAX_LEVEL; level++) {
      for (let difficulty = 1; difficulty <= 10; difficulty++) {
        const c = outcomeChances(level, difficulty);
        expect(OUTCOMES.reduce((sum, o) => sum + c[o], 0)).toBeCloseTo(1);
        expect(Math.min(...Object.values(c))).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('gets likelier with difficulty and rarer with skill', () => {
    for (let level = 1; level < MAX_LEVEL; level++) {
      expect(outcomeChances(level + 1, 10).clean).toBeGreaterThan(outcomeChances(level, 10).clean);
    }
    for (let d = 1; d < 10; d++) {
      expect(outcomeChances(6, d + 1).clean).toBeLessThan(outcomeChances(6, d).clean);
      expect(outcomeChances(6, d + 1).fall).toBeGreaterThan(outcomeChances(6, d).fall);
    }
  });

  it('never makes a dancer perfect', () => {
    expect(outcomeChances(20, 1).clean).toBe(0.98);
  });

  it('rolls outcomes at the stated rates', () => {
    const rng = createRng(3);
    const seen: Record<Outcome, number> = { clean: 0, wobble: 0, stumble: 0, fall: 0 };
    const n = 40000;
    for (let i = 0; i < n; i++) seen[rollOutcome(5, 5, rng)]++;
    const expected = outcomeChances(5, 5);
    for (const o of OUTCOMES) expect(seen[o] / n).toBeCloseTo(expected[o], 1);
  });
});

describe('scoring', () => {
  it('pays more for harder moves and less for repeats', () => {
    expect(movePoints(10)).toBeGreaterThan(movePoints(1));
    expect([0, 1, 2, 3].map(repeatShare)).toEqual([1, 0.6, 0.3, 0.3]);
    const twice = judgePerformance([routine[0], routine[0]], team(20), 1);
    expect(twice.moves[1].available).toBe(Math.round(twice.moves[0].available * 0.6));
  });

  it('adds up, and matches each outcome', () => {
    const result = judgePerformance(routine, team(5), 99);
    let total = 0;
    for (const move of result.moves) {
      expect(move.outcomes).toHaveLength(4);
      move.outcomes.forEach((o, i) => expect(move.points[i]).toBe(Math.round(move.available * OUTCOME_SHARE[o] * timingShare(move.timing[i]))));
      total += move.total;
    }
    expect(result.score).toBe(total);
    expect(result.score).toBeLessThanOrEqual(result.perfectScore);
  });

  it('predicts the average score', () => {
    const scores = Array.from({ length: 3000 }, (_, seed) => judgePerformance(routine, team(4), seed).score);
    const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
    expect(Math.abs(mean - likelyScore(routine, team(4)))).toBeLessThan(5);
  });

  it('gives the same result for the same seed', () => {
    expect(judgePerformance(routine, team(5), 42)).toEqual(judgePerformance(routine, team(5), 42));
  });
});

describe('experience and training', () => {
  it('turns experience into levels and stops at the top', () => {
    expect(skillLevel(0)).toBe(1);
    expect(skillLevel(xpForLevel(3))).toBe(3);
    expect(skillLevel(MAX_XP * 2)).toBe(MAX_LEVEL);
    expect(addXp(MAX_XP - 1, 50)).toBe(MAX_XP);
  });

  it('charges for a class and improves only that skill', () => {
    const before = { ...newGame(1), money: 500 };
    const after = train(before, 'mei', 'leap');
    const was = before.students.find((s) => s.id === 'mei')!;
    const now = after.students.find((s) => s.id === 'mei')!;
    expect(after.money).toBe(500 - trainingCost(was.xp.leap));
    expect(now.xp).toEqual({ ...was.xp, leap: was.xp.leap + TRAINING_XP });
  });

  it('refuses a class that cannot be paid for or is not needed', () => {
    const poor = { ...newGame(1), money: 5 };
    expect(train(poor, 'mei', 'leap')).toBe(poor);
    const done = { ...newGame(1), money: 999, students: [{ id: 'mei', xp: { turn: MAX_XP, leap: 0, jump: 0, timing: 0 } }] };
    expect(train(done, 'mei', 'turn')).toBe(done);
  });
});

describe('competitions', () => {
  const [first, second] = COMPETITIONS;

  it('gives the best medal the score reaches', () => {
    expect(medalFor(first.targets.gold, first)).toBe('gold');
    expect(medalFor(first.targets.silver, first)).toBe('silver');
    expect(medalFor(first.targets.bronze - 1, first)).toBeNull();
  });

  it('get harder and pay more in order', () => {
    for (let i = 1; i < COMPETITIONS.length; i++) {
      expect(COMPETITIONS[i].targets.bronze).toBeGreaterThan(COMPETITIONS[i - 1].targets.bronze);
      expect(COMPETITIONS[i].prizes.gold).toBeGreaterThan(COMPETITIONS[i - 1].prizes.gold);
    }
  });

  it('settles fee, prize, experience and medal together', () => {
    const state = { ...newGame(1), money: 100 };
    const result = judgePerformance(routine, state.students, 5);
    const { state: after, reward } = settleCompetition(state, second, result);
    expect(after.money).toBe(100 - second.entryFee + reward.prize);
    expect(after.competitionsDanced).toBe(1);
    state.students.forEach((s, i) => {
      expect(reward.xp[i]).toEqual(xpEarned(result, i, second.xpFactor));
      for (const skill of SKILLS) {
        expect(after.students[i].xp[skill]).toBe(s.xp[skill] + reward.xp[i][skill]);
        expect(reward.xp[i][skill]).toBeGreaterThan(0);
      }
    });
  });

  it('pays nothing without a medal, but still teaches', () => {
    const state = { ...newGame(1), money: 100 };
    const missed = { ...judgePerformance(routine, state.students, 5), score: 0 };
    for (const competition of COMPETITIONS) {
      const { state: after, reward } = settleCompetition(state, competition, missed);
      expect(reward.medal).toBeNull();
      expect(reward.prize).toBe(0);
      expect(after.money).toBe(100 - competition.entryFee);
      for (const xp of reward.xp) for (const skill of SKILLS) expect(xp[skill]).toBeGreaterThan(0);
    }
  });

  it('never leaves a studio stuck: with no money and a poor routine, experience alone wins a medal', () => {
    expect(first.entryFee).toBe(0);
    const tooHard = ['fouettes', 'soutenu', 'grand-jete', 'chasse', 'saute', 'changement', 'pirouette', 'sissonne'].map(getMove);
    for (let seed = 0; seed < 100; seed++) {
      let state = { ...newGame(seed), money: 0 };
      let goes = 0;
      while (!state.medals[first.id]) {
        expect(++goes).toBeLessThanOrEqual(20);
        state = settleCompetition(state, first, judgePerformance(tooHard, state.students, mixSeed(seed, goes))).state;
      }
      expect(state.money).toBeGreaterThan(0);
    }
  });

  it('keeps the best medal and opens the next competition', () => {
    const state = newGame(1);
    expect(isUnlocked(state, COMPETITIONS, 0)).toBe(true);
    expect(isUnlocked(state, COMPETITIONS, 1)).toBe(false);
    const score = (n: number) => ({ seed: 0, moves: [], endingTiming: [], endingConfused: [], endingMissed: [], score: n, average: n / 4, timingCost: 0, confusionCost: 0, perfectScore: n });
    const gold = settleCompetition(state, first, score(first.targets.gold)).state;
    expect(isUnlocked(gold, COMPETITIONS, 1)).toBe(true);
    const later = settleCompetition(gold, first, score(first.targets.bronze));
    expect(later.state.medals[first.id]).toBe('gold');
    expect(later.reward.unlockedNext).toBe(false);
  });

  it('asks for enough moves and one of each type', () => {
    expect(entryProblem(['turn', 'leap', 'jump'])).toMatch(/at least 4/);
    expect(entryProblem(['turn', 'turn', 'leap', 'leap'])).toMatch(/jump/);
    expect(entryProblem(['turn', 'turn', 'leap', 'jump'])).toBeNull();
  });

  it('allows steps but never asks for them, or takes them in place of a trick', () => {
    expect(entryProblem(['turn', 'leap', 'jump', 'step'])).toBeNull();
    expect(entryProblem(['turn', 'step', 'step', 'jump'])).toBe('Judges want at least one leap.');
  });
});

describe('timing', () => {
  const offsets = (level: number, n = 4000) => {
    const rng = createRng(level);
    let last = 0;
    return Array.from({ length: n }, () => (last = rollTiming(level, last, rng)));
  };
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

  it('tightens with every level, from obvious to in unison', () => {
    for (let level = 1; level < MAX_LEVEL; level++) expect(timingSpread(level + 1)).toBeLessThan(timingSpread(level));
    expect(mean(offsets(2).map(Math.abs))).toBeGreaterThan(0.22);
    expect(Math.max(...offsets(1).map(Math.abs))).toBeLessThanOrEqual(WORST_TIMING);
    expect(Math.max(...offsets(20).map(Math.abs))).toBeLessThan(0.03);
  });

  it('varies between early and late, without leaning one way or drifting', () => {
    const all = offsets(2);
    expect(Math.abs(mean(all))).toBeLessThan(0.03);
    expect(all.filter((o) => o > 0).length / all.length).toBeCloseTo(0.5, 1);
    expect(Math.abs(mean(all.slice(-1000)))).toBeLessThan(0.05);
    expect(new Set(all.map((o) => o.toFixed(3))).size).toBeGreaterThan(300);
  });

  it('never changes too much from one move to the next', () => {
    const all = offsets(1);
    for (let i = 1; i < all.length; i++) expect(Math.abs(all[i] - all[i - 1])).toBeLessThanOrEqual(MAX_TIMING_CHANGE);
  });

  it('costs nothing on the beat and 40% at the worst', () => {
    expect(timingShare(0)).toBe(1);
    expect(timingShare(-ON_BEAT)).toBe(1);
    expect(timingShare(0.3)).toBeCloseTo(timingShare(-0.3));
    expect(timingShare(WORST_TIMING)).toBeCloseTo(0.6);
    expect(mean(offsets(3).map(timingShare))).toBeCloseTo(expectedTimingShare(3), 1);
  });

  it('names early and late', () => {
    expect([-0.3, 0.05, 0.3].map(timingGrade)).toEqual(['early', 'on', 'late']);
  });

  it('affects the score but not who makes mistakes', () => {
    for (let seed = 0; seed < 20; seed++) {
      const loose = judgePerformance(routine, team(5, 1), seed);
      const tight = judgePerformance(routine, team(5, 20), seed);
      expect(loose.moves.map((m) => m.outcomes)).toEqual(tight.moves.map((m) => m.outcomes));
      expect(loose.score).toBeLessThan(tight.score);
      expect(loose.score + loose.timingCost).toBe(tight.score);
      expect(tight.timingCost).toBe(0);
    }
  });
});

describe('steps and endings in the rules', () => {
  const steps = ['step-touch', 'body-roll'].map(getMove);

  it('judges a step on the timing skill alone', () => {
    const only = (timing: number) => ({ turn: 0, leap: 0, jump: 0, timing: xpForLevel(timing) });
    const weak = [{ id: 'a', xp: { ...only(1), turn: MAX_XP, leap: MAX_XP, jump: MAX_XP } }];
    const strong = [{ id: 'a', xp: only(20) }];
    const mistakes = (students: Student[]) => {
      let n = 0;
      for (let seed = 0; seed < 500; seed++) n += judgePerformance(steps, students, seed).moves.filter((m) => m.outcomes[0] !== 'clean').length;
      return n;
    };
    expect(mistakes(weak)).toBeGreaterThan(mistakes(strong) * 3);
    expect(likelyScore(steps, strong)).toBeGreaterThan(likelyScore(steps, weak));
  });

  it('gives all the experience from a step to timing', () => {
    const result = judgePerformance(steps, team(3), 1);
    const xp = xpEarned(result, 0, 1);
    expect([xp.turn, xp.leap, xp.jump]).toEqual([0, 0, 0]);
    expect(xp.timing).toBeGreaterThan(0);
  });

  it('times the ending by skill, without points or any effect on the rest', () => {
    const spread = (level: number) => {
      let sum = 0;
      for (let seed = 0; seed < 300; seed++) for (const t of judgePerformance(routine, team(level), seed).endingTiming) sum += Math.abs(t);
      return sum / 1200;
    };
    expect(spread(1)).toBeGreaterThan(spread(20) * 2);
    const result = judgePerformance(routine, team(1), 5);
    expect(result.endingTiming).toHaveLength(4);
    expect(result.score).toBe(result.moves.reduce((sum, m) => sum + m.total, 0));
  });
});

describe('saved routines', () => {
  const working = (moves: string[]) => ({ ...newGame(1), routine: moves });

  it('saves, loads and keeps going', () => {
    let s = saveRoutine(working(['saute', 'soutenu']), '  Spring   show ');
    expect(s.savedRoutines).toEqual([{ name: 'Spring show', moves: ['saute', 'soutenu'], ending: DEFAULT_ENDING, track: DEFAULT_TRACK }]);
    expect(s.routineName).toBe('Spring show');
    expect(isChanged(s)).toBe(false);
    s = { ...s, routine: ['saute'] };
    expect(isChanged(s)).toBe(true);
    expect(hasUnsavedWork(s)).toBe(true);
    s = loadRoutine(s, 'spring show');
    expect(s.routine).toEqual(['saute', 'soutenu']);
    expect(hasUnsavedWork(s)).toBe(false);
  });

  it('keeps the ending with the routine, and counts a new ending as a change', () => {
    let s = saveRoutine({ ...working(['saute']), ending: 'layback' }, 'One');
    s = { ...s, ending: 'hat-tip' };
    expect(isChanged(s)).toBe(true);
    expect(hasUnsavedWork(s)).toBe(true);
    s = loadRoutine(s, 'One');
    expect(s.ending).toBe('layback');
    expect(isChanged(s)).toBe(false);
  });

  it('keeps the music with the routine, without any effect on the score', () => {
    let s = saveRoutine({ ...working(['saute']), track: 'pop' }, 'One');
    s = { ...s, track: 'classical' };
    expect(isChanged(s)).toBe(true);
    s = loadRoutine(s, 'One');
    expect(s.track).toBe('pop');
    expect(isChanged(s)).toBe(false);
  });

  it('is not changed by later edits to the routine', () => {
    const s = saveRoutine(working(['saute']), 'One');
    expect(addMove(s.routine, 'soutenu', typeOf)).toHaveLength(2);
    expect(s.savedRoutines[0].moves).toEqual(['saute']);
  });

  it('replaces a routine with the same name, whatever the capitals', () => {
    let s = saveRoutine(working(['saute']), 'One');
    s = saveRoutine({ ...s, routine: ['soutenu'] }, 'ONE');
    expect(s.savedRoutines).toEqual([{ name: 'ONE', moves: ['soutenu'], ending: DEFAULT_ENDING, track: DEFAULT_TRACK }]);
  });

  it('refuses an empty name or an empty routine', () => {
    const s = working(['saute']);
    expect(saveRoutine(s, '   ')).toBe(s);
    const none = working([]);
    expect(saveRoutine(none, 'Nothing')).toBe(none);
    expect(cleanName('x'.repeat(99))).toHaveLength(MAX_NAME);
  });

  it('renames without clashing, and follows the open routine', () => {
    let s = saveRoutine(saveRoutine(working(['saute']), 'One'), 'Two');
    expect(renameRoutine(s, 'Two', 'one')).toBe(s);
    s = renameRoutine(s, 'Two', 'Three');
    expect(s.savedRoutines.map((r) => r.name)).toEqual(['One', 'Three']);
    expect(s.routineName).toBe('Three');
    expect(renameRoutine(s, 'Three', 'THREE').routineName).toBe('THREE');
  });

  it('deletes only the saved copy', () => {
    const s = deleteRoutine(saveRoutine(working(['saute']), 'One'), 'One');
    expect(s.savedRoutines).toEqual([]);
    expect(s.routine).toEqual(['saute']);
    expect(s.routineName).toBeNull();
    expect(hasUnsavedWork(s)).toBe(true);
    expect(findSaved(s.savedRoutines, 'One')).toBeUndefined();
  });
});

describe('routine editing', () => {
  it('adds, inserts, reorders and removes without changing the original', () => {
    const start = ['a', 'b', 'c'];
    expect(addMove(start, 'x', () => 'turn')).toEqual(['a', 'b', 'c', 'x']);
    expect(addMove(start, 'x', () => 'turn', 1)).toEqual(['a', 'x', 'b', 'c']);
    expect(reorderMove(start, 0, 2)).toEqual(['b', 'c', 'a']);
    expect(reorderMove(start, 2, 0)).toEqual(['c', 'a', 'b']);
    expect(removeMove(start, 1)).toEqual(['a', 'c']);
    expect(start).toEqual(['a', 'b', 'c']);
  });

  const step = 'grapevine';
  const build = (ids: string[]) => ids.reduce<string[]>((routine, id) => addMove(routine, id, typeOf), []);

  it('takes eight moves of any kind, and two more steps', () => {
    const tricks = Array<string>(OPEN_PLACES).fill('saute');
    expect(build([...tricks, 'soutenu'])).toEqual(tricks);
    expect(hasRoom(tricks, 'turn', typeOf)).toBe(false);
    expect(hasRoom(tricks, 'step', typeOf)).toBe(true);
    const full = [...tricks, step, step];
    expect(build(full)).toEqual(full);
    expect(build([...full, step])).toEqual(full);
    expect(build(Array<string>(12).fill(step))).toHaveLength(MAX_ROUTINE);
  });

  it('lets steps go anywhere, using their own places first', () => {
    expect(placesUsed([step, 'saute', step, step], typeOf)).toEqual({ open: 2, step: 2 });
    const full = build([step, step, ...Array<string>(OPEN_PLACES).fill('saute')]);
    expect(full).toHaveLength(MAX_ROUTINE);
    expect(addMove(Array<string>(OPEN_PLACES).fill('saute'), step, typeOf, 3)[3]).toBe(step);
  });

  it('keeps to the limits however a routine is edited', () => {
    const rng = createRng(5);
    let routine: string[] = [];
    let longest = 0;
    for (let i = 0; i < 5000; i++) {
      const at = Math.floor(rng() * (routine.length + 1));
      const what = rng();
      if (what < 0.6) routine = addMove(routine, MOVES[Math.floor(rng() * MOVES.length)].id, typeOf, at);
      else if (what < 0.8) routine = reorderMove(routine, at, Math.floor(rng() * 10));
      else routine = removeMove(routine, at);
      const used = placesUsed(routine, typeOf);
      expect(used.open).toBeLessThanOrEqual(OPEN_PLACES);
      expect(used.step).toBeLessThanOrEqual(STEP_PLACES);
      expect(build(routine)).toEqual(routine);
      longest = Math.max(longest, routine.length);
    }
    expect(longest).toBe(MAX_ROUTINE);
  });
});

describe('the team', () => {
  const rich = { ...newGame(1), money: 1e6 };
  const fill = (from = rich) => {
    let s = from;
    while (hire(s) !== s) s = hire(s);
    return s;
  };

  it('opens with the same four', () => {
    expect(newGame(1).students.map((s) => s.id)).toEqual(['amara', 'felix', 'mei', 'rowan']);
  });

  it('hires a beginner for the stated price, and stops when the studio is full or when the money runs out', () => {
    const after = hire(rich);
    expect(after.money).toBe(rich.money - hireCost(4));
    expect(after.students).toHaveLength(5);
    expect(after.students[4]).toEqual({ id: nextRecruit(rich).id, xp: { turn: 0, leap: 0, jump: 0, timing: 0 } });
    expect(after.students.slice(0, 4)).toEqual(rich.students);
    expect(fill().students).toHaveLength(MAX_STUDIO);
    const short = { ...rich, money: hireCost(4) - 1 };
    expect(hire(short)).toBe(short);
    expect(hire({ ...rich, money: hireCost(4) }).money).toBe(0);
  });

  it('lets a dancer go for good, with no refund, but never the last', () => {
    const s = dismiss(fill(), 'mei');
    expect(s.students).toHaveLength(MAX_STUDIO - 1);
    expect(s.students.some((d) => d.id === 'mei')).toBe(false);
    expect(s.money).toBe(fill().money);
    expect(dismiss(s, 'mei')).toBe(s);
    let one = s;
    for (const d of s.students) one = dismiss(one, d.id);
    expect(one.students).toHaveLength(1);
  });

  it('keeps names, looks and people distinct through years of comings and goings', () => {
    const rng = createRng(3);
    const seen = new Set<string>(STUDENTS.map((s) => s.id));
    let s = rich;
    for (let i = 0; i < 400; i++) {
      if (s.students.length < MAX_STUDIO && rng() < 0.7) {
        s = hire({ ...s, money: 1e6 });
        const { id } = s.students.at(-1)!;
        expect(seen.has(id)).toBe(false);
        seen.add(id);
      } else s = dismiss(s, s.students[Math.floor(rng() * s.students.length)].id);
      const team = profiles(s.students);
      expect(new Set(team.map((p) => p.name)).size).toBe(team.length);
      expect(new Set(team.map((p) => p.look)).size).toBe(team.length);
    }
  });

  it('gives a full studio people who can be told apart, though all of them wear black', () => {
    const luminance = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    const lab = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => luminance(parseInt(hex.slice(i, i + 2), 16) / 255));
      const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
      const [x, y, z] = [f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), f(0.2126 * r + 0.7152 * g + 0.0722 * b), f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883)];
      return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
    };
    const apart = (a: string, b: string) => Math.hypot(...lab(a).map((v, k) => v - lab(b)[k]));
    // The same hairstyle is fine if its colour, their skin or a headband is clearly different. About 2 is the least anyone can see.
    const alike = (a: StudentProfile['look'], b: StudentProfile['look']) => a.hairStyle === b.hairStyle && a.band === b.band && apart(a.hair, b.hair) < 18 && apart(a.skin, b.skin) < 18;
    const looks = [...new Set([...STUDENTS.map((s) => s.look), ...Array.from({ length: 200 }, (_, n) => recruit(n).look)])];
    const pairs = looks.flatMap((a, i) => looks.slice(0, i).filter((b) => alike(a, b)).map((b) => [a, b]));
    expect(pairs).toEqual([]);
    const team = profiles(fill().students);
    expect(new Set(team.map((p) => JSON.stringify(p.uniform))).size).toBe(MAX_STUDIO);
  });

  it('dresses everyone in the uniform, the same one for good', () => {
    const everyone = [...STUDENTS, ...Array.from({ length: 300 }, (_, n) => recruit(n))];
    const kinds = new Set<string>();
    for (const { name, uniform } of everyone) {
      const { top, legs, colour } = uniform;
      kinds.add(JSON.stringify(uniform));
      if (uniform.for === 'boy') expect([top === 'shirt', ['trousers', 'shorts'].includes(legs), ['black', 'grey'].includes(colour)], name).toEqual([true, true, true]);
      else expect([['leotard', 'crop'].includes(top), ['leggings', 'shorts'].includes(legs), colour === 'black'], name).toEqual([true, true, true]);
      // It belongs to the person, however often their name comes round.
      expect(uniform).toEqual(everyone.find((p) => p.name === name)!.uniform);
    }
    // Eight for boys and eight for girls.
    expect(kinds.size).toBe(16);
    // Someone hired under the old lists wears what their name wears.
    expect(findProfile('recruit-3')!.uniform).toEqual(recruit(3).uniform);
  });

  it('finds the same person from their id, and nobody from a made-up one', () => {
    expect(findProfile('dancer-7')).toBe(recruit(7));
    // Anyone hired before the lists grew keeps the name and look they had.
    expect(findProfile('recruit-25')).toMatchObject({ name: 'Ines', look: findProfile('recruit-1')!.look });
    expect(findProfile('recruit-3')!.name).toBe('Kofi');
    for (const id of ['recruit-', 'recruit--1', 'recruit-1.5', 'nobody', 'undefined']) expect(findProfile(id)).toBeUndefined();
  });

  it('performs with the whole main group, and teaches all of it', () => {
    for (const team of [dismiss(dismiss(dismiss(rich, 'mei'), 'amara'), 'felix'), hire(rich), hire(hire(hire(rich)))]) {
      const result = judgePerformance(['saute', 'grapevine'].map(getMove), team.students, 4);
      for (const m of result.moves) expect([m.outcomes, m.timing, m.points].map((list) => list.length)).toEqual([0, 0, 0].map(() => team.students.length));
      expect(result.endingTiming).toHaveLength(team.students.length);
      const { state } = settleCompetition(team, COMPETITIONS[0], result);
      expect(state.students.map((d) => d.id)).toEqual(team.students.map((d) => d.id));
      expect(state.students.every((d, i) => d.xp.timing > team.students[i].xp.timing)).toBe(true);
    }
  });

  it('is saved as it is, and repaired if damaged', () => {
    const read = (state: object) => parseSave(JSON.stringify({ version: 4, seed: 1, ...state }), MOVE_KINDS, ENDING_IDS, TRACK_IDS)!;
    const s = dismiss(fill(), 'felix');
    expect(parseSave(serialise(s), MOVE_KINDS, ENDING_IDS, TRACK_IDS)).toEqual(s);
    const xp = { turn: 5, leap: 5, jump: 5, timing: 5 };
    const damaged = read({ students: [{ id: 'mei', xp }, { id: 'mei', xp }, { id: 'ghost', xp }, { id: 'recruit-2' }, 4] });
    expect(damaged.students).toEqual([{ id: 'mei', xp }, { id: 'recruit-2', xp: { turn: 0, leap: 0, jump: 0, timing: 0 } }]);
    expect(read({ students: [] }).students).toEqual(newGame(1).students);
    // More than the limit: nobody is lost, only as many as fit are in the main group, and hiring waits until there is room.
    const crowd = read({ money: 1e6, students: Array.from({ length: 30 }, (_, i) => ({ id: `recruit-${i}`, xp })) });
    expect(crowd.students).toHaveLength(30);
    expect(crowd.lineUp).toHaveLength(MAX_IN_GROUP);
    expect(hire(crowd)).toBe(crowd);
    const smaller = crowd.students.slice(0, 31 - MAX_STUDIO).reduce((c, d) => dismiss(c, d.id), crowd);
    expect(hire(smaller).students).toHaveLength(MAX_STUDIO);
  });
});

describe('the line-up', () => {
  const rich = { ...newGame(1), money: 1e6 };
  const read = (state: object) => parseSave(JSON.stringify({ version: 4, seed: 1, ...state }), MOVE_KINDS, ENDING_IDS, TRACK_IDS)!;

  it('swaps two dancers and leaves everyone else alone', () => {
    const swapped = swapPlaces(rich, 0, 2);
    expect(swapped.lineUp).toEqual(['mei', 'felix', 'amara', 'rowan']);
    expect(whoStandsWhere(swapped)).toEqual([2, 1, 0, 3]);
    expect(swapPlaces(swapped, 2, 0)).toEqual(rich);
    for (const [a, b] of [[1, 1], [0, 4], [-1, 2]]) expect(swapPlaces(rich, a, b)).toBe(rich);
  });

  it('gives a hire the place that opens up, and closes up in order when someone leaves', () => {
    const swapped = swapPlaces(rich, 0, 3);
    const five = hire(swapped);
    expect(five.lineUp).toEqual(['rowan', 'felix', 'mei', 'amara', 'dancer-0']);
    const moved = swapPlaces(five, 1, 4);
    expect(dismiss(moved, 'mei').lineUp).toEqual(['rowan', 'dancer-0', 'amara', 'felix']);
    expect(dismiss(moved, 'nobody')).toBe(moved);
  });

  it('never changes what happens to anyone, or what it is worth', () => {
    let state = rich;
    while (hire(state) !== state) state = hire(state);
    const moved = swapPlaces(swapPlaces(swapPlaces(state, 0, 14), 3, 4), 1, 12);
    expect(moved.students).toBe(state.students);
    expect(judgePerformance(routine, moved.students, 5)).toEqual(judgePerformance(routine, state.students, 5));
    const result = judgePerformance(routine, state.students, 5);
    const [a, b] = [settleCompetition(state, COMPETITIONS[0], result), settleCompetition(moved, COMPETITIONS[0], result)];
    expect(b.reward).toEqual(a.reward);
    expect(b.state.students).toEqual(a.state.students);
    expect(b.state.lineUp).toEqual(moved.lineUp);
  });

  it('never has anyone in it twice, or anyone who has left, through any amount of swapping, hiring and leaving', () => {
    const rng = createRng(8);
    const pick = (n: number) => Math.floor(rng() * n);
    let s = rich;
    for (let i = 0; i < 400; i++) {
      const size = s.students.length;
      const roll = rng();
      s = roll < 0.6 ? swapPlaces(s, pick(size), pick(size)) : roll < 0.82 ? hire({ ...s, money: 1e6 }) : dismiss(s, s.students[pick(size)].id);
      expect(new Set(s.lineUp).size).toBe(s.lineUp.length);
      expect(s.lineUp.every((id) => s.students.some((d) => d.id === id))).toBe(true);
      expect(s.lineUp.length).toBeLessThanOrEqual(MAX_IN_GROUP);
    }
    expect(read(JSON.parse(serialise(s))).lineUp).toEqual(s.lineUp);
  });

  it('stands an older save where it always stood, and mends a damaged line-up', () => {
    for (const text of [oldSave, secondSave]) expect(parseSave(text, MOVE_KINDS, ENDING_IDS, TRACK_IDS)!.lineUp).toEqual(['amara', 'felix', 'mei', 'rowan']);
    const students = ['mei', 'recruit-3', 'felix'].map((id) => ({ id }));
    expect(read({ students }).lineUp).toEqual(['mei', 'recruit-3', 'felix']);
    expect(read({ students, lineUp: ['felix', 'ghost', 'felix', 7, 'mei'] }).lineUp).toEqual(['felix', 'mei']);
    expect(read({ students, lineUp: 'felix' }).lineUp).toEqual(['mei', 'recruit-3', 'felix']);
  });
});

describe('groups', () => {
  const rich = { ...newGame(1), money: 1e6, routine: ['soutenu', 'pas-de-chat', 'saute', 'pirouette'], track: 'pop' };
  const read = (state: object) => parseSave(JSON.stringify({ version: 4, seed: 1, ...state }), MOVE_KINDS, ENDING_IDS, TRACK_IDS)!;
  const reread = (state: object) => read(JSON.parse(JSON.stringify(state)));
  const two = createGroup(rich, 'Leapers', ['rowan', 'felix']);

  it('makes a sub-group that starts with the main routine and leaves the team alone', () => {
    expect(activeGroup(rich)).toMatchObject({ id: MAIN, lineUp: rich.lineUp, routine: rich.routine });
    expect(activeGroup(two)).toEqual({ id: 'group-1', name: 'Leapers', lineUp: ['felix', 'rowan'], routine: rich.routine, ending: DEFAULT_ENDING, track: 'pop', routineName: null });
    expect(dancersIn(two)).toEqual([rich.students[1], rich.students[3]]);
    expect({ ...two, groups: [], active: MAIN }).toEqual(rich);
  });

  it('allows three, each with a name of its own and at least one dancer', () => {
    expect(createGroup(rich, 'Empty', [])).toBe(rich);
    expect(createGroup(rich, 'Ghosts', ['ghost'])).toBe(rich);
    for (const name of ['', '  ', ' leapers ', 'main GROUP']) expect(createGroup(two, name, ['mei'])).toBe(two);
    expect(suggestName(createGroup(rich, 'group 1', ['mei']))).toBe('Group 2');
    let state = two;
    for (let i = 0; i < 5; i++) state = createGroup(state, suggestName(state), ['mei', 'felix']);
    expect(state.groups.map((g) => g.name)).toEqual(['Leapers', 'Group 1', 'Group 2']);
    expect(state.groups).toHaveLength(MAX_GROUPS);
    // A freed place gets an id nobody else has.
    state = createGroup(deleteGroup(state, 'group-2'), 'Again', ['mei']);
    expect(new Set(state.groups.map((g) => g.id)).size).toBe(3);
    expect(createGroup(rich, 'x'.repeat(50), ['mei']).groups[0].name).toHaveLength(MAX_GROUP_NAME);
  });

  it('changes who is in a group without disturbing where the others stand', () => {
    const swapped = swapPlaces(two, 0, 1);
    expect(activeGroup(swapped).lineUp).toEqual(['rowan', 'felix']);
    expect(whoStandsWhere(swapped)).toEqual([1, 0]);
    expect(swapped.lineUp).toEqual(rich.lineUp);
    const edited = editGroup(swapped, 'group-1', 'Flyers', ['amara', 'felix', 'rowan', 'ghost']);
    expect(activeGroup(edited)).toMatchObject({ name: 'Flyers', lineUp: ['rowan', 'felix', 'amara'] });
    expect(activeGroup(editGroup(edited, 'group-1', 'flyers', ['felix'])).lineUp).toEqual(['felix']);
    expect(editGroup(two, 'group-1', 'Leapers', [])).toBe(two);
    expect(editGroup(two, 'group-1', 'Main group', ['mei'])).toBe(two);
    expect(activeGroup(chooseGroup(editGroup(two, MAIN, 'Mine', ['mei']), MAIN))).toMatchObject({ name: 'Main group', lineUp: ['mei'] });
    expect(nameProblem(two, 'Leapers', 'group-1')).toBeNull();
  });

  it('gives each group its own routine, ending, music and line-up', () => {
    const own = changeWork(two, { routine: ['saute'], ending: 'layback', track: 'classical' });
    const main = chooseGroup(own, MAIN);
    expect(activeGroup(main)).toMatchObject({ routine: rich.routine, ending: DEFAULT_ENDING, track: 'pop' });
    const changed = changeWork(main, { routine: [] });
    expect(activeGroup(chooseGroup(changed, 'group-1'))).toMatchObject({ routine: ['saute'], ending: 'layback', track: 'classical' });
    expect(chooseGroup(main, 'group-9')).toBe(main);
  });

  it('shares saved routines, and tells every group when one is renamed or deleted', () => {
    let s = saveRoutine(two, 'Show');
    s = loadRoutine(chooseGroup(s, MAIN), 'Show');
    expect(allGroups(s).map((g) => g.routineName)).toEqual(['Show', 'Show']);
    s = renameRoutine(s, 'Show', 'Gala');
    expect(allGroups(s).map((g) => g.routineName)).toEqual(['Gala', 'Gala']);
    // Saving over it changes the shared copy, not what the other group is dancing.
    const over = saveRoutine(changeWork(s, { routine: ['saute'] }), 'GALA');
    expect(allGroups(over).map((g) => g.routineName)).toEqual(['GALA', 'GALA']);
    expect(isChanged(over)).toBe(false);
    expect(isChanged(chooseGroup(over, 'group-1'))).toBe(true);
    expect(hasUnsavedWork(over, over.groups[0])).toBe(true);
    s = deleteRoutine(s, 'gala');
    expect(allGroups(s).map((g) => g.routineName)).toEqual([null, null]);
    expect(allGroups(s).map((g) => g.routine)).toEqual([rich.routine, rich.routine]);
  });

  it('scores a group by its own size, teaches only its dancers and pays the studio', () => {
    const result = judgePerformance(routine, dancersIn(two), 5);
    expect(result.moves[0].outcomes).toHaveLength(2);
    const points = result.moves.flatMap((m) => m.points).reduce((a, b) => a + b, 0);
    expect(Math.abs(result.score - teamScore(points, 2))).toBeLessThanOrEqual(routine.length);
    const { state, reward } = settleCompetition(two, { ...COMPETITIONS[0], targets: { bronze: 0, silver: 1e5, gold: 1e5 } }, result);
    expect(reward.xp).toHaveLength(2);
    expect([state.students[0], state.students[2]]).toEqual([two.students[0], two.students[2]]);
    expect(state.students[1].xp.timing).toBe(two.students[1].xp.timing + reward.xp[0].timing);
    expect(state.students[3].xp.timing).toBe(two.students[3].xp.timing + reward.xp[1].timing);
    expect(state.money).toBe(two.money + COMPETITIONS[0].prizes.bronze);
    expect(isUnlocked(chooseGroup(state, MAIN), COMPETITIONS, 1)).toBe(true);
  });

  it('never changes what happens to the main group', () => {
    const back = chooseGroup(two, MAIN);
    const result = judgePerformance(routine, dancersIn(rich), 5);
    expect(judgePerformance(routine, dancersIn(back), 5)).toEqual(result);
    expect(settleCompetition(back, COMPETITIONS[0], result).reward).toEqual(settleCompetition(rich, COMPETITIONS[0], result).reward);
    expect(settleCompetition(back, COMPETITIONS[0], result).state.students).toEqual(settleCompetition(rich, COMPETITIONS[0], result).state.students);
  });

  it('puts a hire in the main group, and takes a leaver out of every group', () => {
    const five = hire(two);
    expect(five.lineUp).toHaveLength(5);
    expect(activeGroup(five).lineUp).toEqual(['felix', 'rowan']);
    const more = createGroup(five, 'Solo', ['felix']);
    const left = dismiss(more, 'felix');
    expect(allGroups(left).map((g) => g.lineUp)).toEqual([['amara', 'mei', 'rowan', 'dancer-0'], ['rowan'], []]);
    // The empty one keeps its name and routine until someone new is put in it.
    expect(activeGroup(left)).toMatchObject({ name: 'Solo', routine: rich.routine });
    expect(dancersIn(left)).toEqual([]);
    expect(reread(left)).toEqual(left);
    expect(activeGroup(editGroup(left, 'group-2', 'Solo', ['mei'])).lineUp).toEqual(['mei']);
  });

  it('has room for the whole studio in every group', () => {
    let s = two;
    while (hire(s) !== s) s = hire(s);
    const everyone = s.students.map((d) => d.id);
    expect(everyone).toHaveLength(MAX_STUDIO);
    expect(s.lineUp).toEqual(everyone);
    const big = editGroup(s, 'group-1', 'Leapers', everyone);
    expect(activeGroup(big).lineUp).toHaveLength(MAX_IN_GROUP);
    expect(MAX_IN_GROUP).toBe(MAX_STUDIO);
    // All of them perform, and all of them learn from it.
    const result = judgePerformance(routine, dancersIn(big), 5);
    expect(result.moves[0].points).toHaveLength(MAX_STUDIO);
    expect(settleCompetition(big, COMPETITIONS[0], result).state.students.every((d, i) => d !== big.students[i])).toBe(true);
    expect(reread(big)).toEqual(big);
    // Coming out of a group is not leaving the studio, and going back is allowed.
    const out = editGroup(big, MAIN, '', everyone.slice(1));
    expect([out.lineUp.length, out.students]).toEqual([MAX_STUDIO - 1, big.students]);
    expect(editGroup(out, MAIN, '', everyone).lineUp).toEqual([...everyone.slice(1), everyone[0]]);
  });

  it('loads a studio from when a group held ten as it was, and adds the rest only when asked', () => {
    let s = rich;
    while (hire(s) !== s) s = hire(s);
    const ten = s.lineUp.slice(0, 10).reverse();
    const old = reread({ ...s, lineUp: ten });
    expect(old.lineUp).toEqual(ten);
    expect(notInMain(old)).toEqual(s.lineUp.slice(10));
    const all = everyoneInMain(old);
    expect(all.lineUp).toEqual([...ten, ...s.lineUp.slice(10)]);
    expect(all.students).toBe(old.students);
    expect(notInMain(all)).toEqual([]);
    // Someone who was not chosen stays out until the player says so.
    expect(hire({ ...dismiss(old, s.lineUp[14]), money: 1e6 }).lineUp).toHaveLength(11);
  });

  it('can lose everyone from the main group and still go on', () => {
    const alone = editGroup(rich, MAIN, '', ['mei']);
    const empty = dismiss(alone, 'mei');
    expect([empty.lineUp, empty.students.length]).toEqual([[], 3]);
    expect(reread(empty)).toEqual(empty);
    expect(hire(empty).lineUp).toHaveLength(1);
  });

  it('deletes a group without losing a dancer', () => {
    const gone = deleteGroup(two, 'group-1');
    expect(gone).toEqual(rich);
    expect(deleteGroup(gone, MAIN)).toBe(gone);
    const other = createGroup(two, 'Other', ['mei']);
    expect(deleteGroup(other, 'group-1').active).toBe('group-2');
  });

  it('loads older saves with only a main group, and repairs damaged groups', () => {
    for (const text of [oldSave, secondSave]) {
      const old = parseSave(text, MOVE_KINDS, ENDING_IDS, TRACK_IDS)!;
      expect([old.groups, old.active]).toEqual([[], MAIN]);
      expect(activeGroup(old).routine).toEqual(JSON.parse(text).routine);
    }
    expect(reread(two)).toEqual(two);
    const good = { id: 'group-1', name: 'Good', lineUp: ['mei', 'ghost', 'mei', 3], routine: ['saute', 'moonwalk'], ending: 'moonwalk', track: 7, routineName: 'Missing' };
    const groups = [good, { ...good, name: 'Twin id' }, { ...good, id: 'group-2', name: 'good' }, { ...good, id: MAIN, name: 'Fake' }, { id: 'group-3' }, 5, { id: 'group-4', name: 'Bare' }, { id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
    const students = newGame(1).students;
    const mended = read({ students, groups, active: 'group-7' });
    expect(mended.active).toBe(MAIN);
    expect(mended.groups.map((g) => g.name)).toEqual(['Good', 'Bare', 'A']);
    expect(mended.groups[0]).toEqual({ id: 'group-1', name: 'Good', lineUp: ['mei'], routine: ['saute'], ending: DEFAULT_ENDING, track: DEFAULT_TRACK, routineName: null });
    expect(mended.groups[1].lineUp).toEqual([]);
    expect(read({ students, groups: 'none' }).groups).toEqual([]);
  });

  it('stays sound through any amount of hiring, leaving and regrouping', () => {
    const rng = createRng(12);
    const pick = (n: number) => Math.floor(rng() * n);
    let s = rich;
    for (let i = 0; i < 600; i++) {
      const some = s.students.filter(() => rng() < 0.5).map((d) => d.id);
      const group = allGroups(s)[pick(4)]?.id ?? 'none';
      const act = pick(7);
      if (act === 0) s = hire({ ...s, money: 1e6 });
      else if (act === 1) s = dismiss(s, s.students[pick(s.students.length)].id);
      else if (act === 2) s = createGroup(s, suggestName(s), some);
      else if (act === 3) s = editGroup(s, group, suggestName(s), some);
      else if (act === 4 && rng() < 0.4) s = deleteGroup(s, group);
      else if (act === 5) s = chooseGroup(s, allGroups(s)[pick(4)]?.id ?? MAIN);
      else s = swapPlaces(s, pick(4), pick(4));
      const team = s.students.map((d) => d.id);
      for (const g of allGroups(s)) expect([new Set(g.lineUp).size, g.lineUp.every((id) => team.includes(id)), g.lineUp.length <= MAX_IN_GROUP]).toEqual([g.lineUp.length, true, true]);
      expect(s.groups.length).toBeLessThanOrEqual(MAX_GROUPS);
      expect(whoStandsWhere(s)).not.toContain(-1);
    }
    expect(reread(s)).toEqual(s);
  });
});

describe('team size and the score', () => {
  const of = (...levels: number[]): Student[] => levels.map((l, i) => ({ ...team(l)[0], id: `s${i}` }));
  const best = (students: readonly Student[]) => {
    const ranked = [...MOVES].sort((a, b) => likelyScore([b], students) - likelyScore([a], students));
    return ranked.reduce<typeof ranked>((list, m) => (hasRoom(list.map((x) => x.id), m.type, typeOf) ? [...list, m] : list), []);
  };
  const likely = (students: readonly Student[]) => likelyScore(best(students), students);

  it('scores a team of four as the sum of its dancers, as it always has', () => {
    for (let seed = 0; seed < 200; seed++) {
      const result = judgePerformance(routine, of(3, 9, 14, 20), seed);
      for (const m of result.moves) expect(m.total).toBe(m.points.reduce((a, b) => a + b, 0));
      expect(result.score).toBe(result.moves.flatMap((m) => m.points).reduce((a, b) => a + b, 0));
    }
  });

  it('adds up, whatever the size of the team', () => {
    for (let size = 1; size <= MAX_IN_GROUP; size++) {
      const result = judgePerformance(routine, of(...Array(size).fill(8)), size);
      expect(result.score).toBe(result.moves.reduce((sum, m) => sum + m.total, 0));
      const dancers = result.moves.flatMap((m) => m.points).reduce((a, b) => a + b, 0) / size;
      expect(result.average).toBe(Math.round(dancers));
      expect(Math.abs(result.score - dancers * sizeMultiplier(size))).toBeLessThan(routine.length);
      expect(result.score).toBeGreaterThan(result.average);
    }
  });

  it('gives a bigger bonus to a bigger team, but less than its share', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(sizeMultiplier)).toEqual([2.8, 3.1, 3.45, 4, 4.17, 4.37, 4.56, 4.74, 4.91, 5.06]);
    // Each dancer from the eighth on adds a little less than the one before.
    for (let size = 8; size <= MAX_IN_GROUP; size++) expect(sizeMultiplier(size) - sizeMultiplier(size - 1)).toBeLessThan(sizeMultiplier(size - 1) - sizeMultiplier(size - 2));
    for (let size = 2; size <= MAX_IN_GROUP; size++) expect(sizeMultiplier(size)).toBeGreaterThan(sizeMultiplier(size - 1));
    for (let size = 5; size <= MAX_IN_GROUP; size++) expect(teamScore(100 * size, size)).toBeLessThan(100 * size);
  });

  it('drops when a beginner joins and rises once they catch up', () => {
    const fresh = newGame(1);
    expect(likelyScore(best(fresh.students), withNext(fresh))).toBeLessThan(likely(fresh.students));
    for (let size = 4; size < MAX_IN_GROUP; size++) {
      // Below level 4 a beginner is nearly as good as the rest, so there is little to lose.
      for (const level of [4, 6, 10, 15, 20]) {
        const state = { ...fresh, lineUp: Array.from({ length: size }, (_, i) => `s${i}`), students: of(...Array(size).fill(level)) };
        expect(likely(withNext(state))).toBeLessThan(likely(state.students));
        expect(likely(withNextTrained(state))).toBeGreaterThan(likely(state.students));
      }
    }
  });

  it('is no better for dropping the weakest of four, unless they were left far behind', () => {
    const { students } = newGame(1);
    for (const s of students) expect(likely(students.filter((o) => o !== s))).toBeLessThan(likely(students) * 0.9);
    for (const level of [2, 4, 8, 12, 16, 20]) {
      for (const weakest of [level, Math.ceil(level * 0.6)]) {
        const four = of(level, level, level, weakest);
        for (const keep of [3, 2, 1]) expect(likely(four.slice(0, keep))).toBeLessThan(likely(four));
      }
    }
  });

  it('charges more for each hire, and never pays for letting someone go', () => {
    for (let size = 2; size < MAX_STUDIO; size++) expect(hireCost(size)).toBeGreaterThan(hireCost(size - 1));
    expect([4, 5, 6, 7, 8, 9].map(hireCost)).toEqual([160, 200, 240, 280, 320, 360]);
    const state = { ...newGame(1), money: 5000 };
    const again = hire(dismiss(state, 'mei'));
    expect(again.students).toHaveLength(4);
    expect(again.money).toBeLessThan(state.money);
    expect(likely(again.students)).toBeLessThan(likely(state.students));
  });
});

describe('saving', () => {
  it('survives a round trip', () => {
    const state = { ...newGame(12), money: 345, routine: ['saute', 'saute'], ending: 'low-kneel', routineName: 'Twice', savedRoutines: [{ name: 'Twice', moves: ['saute', 'saute'], ending: 'layback', track: 'pop' }], track: 'classical', medals: { village: 'silver' as const }, competitionsDanced: 3 };
    expect(parseSave(serialise(state), MOVE_KINDS, ENDING_IDS, TRACK_IDS)).toEqual(state);
  });

  it('brings a real save from the first version up to date', () => {
    const old = JSON.parse(oldSave);
    const state = parseSave(oldSave, MOVE_KINDS, ENDING_IDS, TRACK_IDS)!;
    for (const key of ['money', 'routine', 'medals', 'seed', 'competitionsDanced', 'rehearsalsDanced'] as const) expect(state[key]).toEqual(old[key]);
    state.students.forEach((s, i) => {
      const { timing, ...rest } = s.xp;
      expect(rest).toEqual(old.students[i].xp);
      const levels = Object.values(rest).map(skillLevel);
      expect(skillLevel(timing)).toBeGreaterThan(1.5);
      expect(skillLevel(timing)).toBeLessThanOrEqual(Math.max(...levels));
    });
    expect(state.savedRoutines).toEqual([]);
    expect(isUnlocked(state, COMPETITIONS, 1)).toBe(true);
    // Once saved again it must read back exactly, not be converted twice.
    expect(parseSave(serialise(state), MOVE_KINDS, ENDING_IDS, TRACK_IDS)).toEqual(state);
  });

  it('brings a real save from the second version up to date, with the default ending', () => {
    const old = JSON.parse(secondSave);
    const state = parseSave(secondSave, MOVE_KINDS, ENDING_IDS, TRACK_IDS)!;
    const { version, savedRoutines, ...same } = old;
    expect(version).toBe(2);
    expect(state).toEqual({ ...same, lineUp: ['amara', 'felix', 'mei', 'rowan'], groups: [], active: MAIN, recruitsMet: 0, ending: DEFAULT_ENDING, track: DEFAULT_TRACK, savedRoutines: savedRoutines.map((r: object) => ({ ...r, ending: DEFAULT_ENDING, track: DEFAULT_TRACK })), rehearsalsFinished: 0, dances: state.dances, attendance: {}, register: null, openNotes: null, noted: [], pastNotes: {}, goodFor: {} });
    expect(savedRoutines).toHaveLength(2);
    expect(isChanged(state)).toBe(false);
    expect(parseSave(serialise(state), MOVE_KINDS, ENDING_IDS, TRACK_IDS)).toEqual(state);
  });

  it('keeps a full routine of ten, and trims one that breaks the limits', () => {
    const tricks = Array<string>(OPEN_PLACES).fill('saute');
    const full = ['grapevine', ...tricks, 'grapevine'];
    const state = { ...newGame(3), routine: full, routineName: 'Ten', savedRoutines: [{ name: 'Ten', moves: full, ending: DEFAULT_ENDING, track: DEFAULT_TRACK }] };
    expect(parseSave(serialise(state), MOVE_KINDS, ENDING_IDS, TRACK_IDS)).toEqual(state);
    const tooMany = parseSave(serialise({ ...state, routine: [...tricks, 'soutenu', 'grapevine'] }), MOVE_KINDS, ENDING_IDS, TRACK_IDS)!;
    expect(tooMany.routine).toEqual([...tricks, 'grapevine']);
  });

  it('keeps medals and open competitions won under lower targets', () => {
    const medals = { village: 'gold' as const, town: 'bronze' as const };
    const state = parseSave(serialise({ ...newGame(3), medals }), MOVE_KINDS, ENDING_IDS, TRACK_IDS)!;
    expect(state.medals).toEqual(medals);
    expect(COMPETITIONS.map((_, i) => isUnlocked(state, COMPETITIONS, i))).toEqual([true, true, true, false, false]);
  });

  it('gives a third version save jazz for everything, and swaps music it does not know', () => {
    const third = { ...JSON.parse(secondSave), version: 3, ending: 'layback' };
    const state = parseSave(JSON.stringify(third), MOVE_KINDS, ENDING_IDS, TRACK_IDS)!;
    expect(state.ending).toBe('layback');
    expect([state.track, ...state.savedRoutines.map((r) => r.track)]).toEqual([DEFAULT_TRACK, DEFAULT_TRACK, DEFAULT_TRACK]);
    expect(parseSave(JSON.stringify({ version: 4, track: 'polka' }), MOVE_KINDS, ENDING_IDS, TRACK_IDS)!.track).toBe(DEFAULT_TRACK);
  });

  it('swaps an ending it does not know for the default', () => {
    const state = parseSave(JSON.stringify({ version: 3, ending: 'moonwalk', savedRoutines: [{ name: 'A', moves: ['saute'], ending: 4 }] }), MOVE_KINDS, ENDING_IDS, TRACK_IDS)!;
    expect(state.ending).toBe(DEFAULT_ENDING);
    expect(state.savedRoutines[0].ending).toBe(DEFAULT_ENDING);
  });

  it('does not send an experienced old team back to the start on timing', () => {
    const xp = { turn: xpForLevel(12), leap: xpForLevel(12), jump: xpForLevel(12) };
    const state = parseSave(JSON.stringify({ version: 1, seed: 1, students: [{ id: 'mei', xp }] }), MOVE_KINDS, ENDING_IDS, TRACK_IDS)!;
    expect(skillLevel(state.students.find((s) => s.id === 'mei')!.xp.timing)).toBeGreaterThan(9);
  });

  it('repairs damaged saved routines', () => {
    const savedRoutines = [{ name: 'Good', moves: ['saute', 'moonwalk'] }, { name: 'good', moves: ['saute'] }, { name: '', moves: ['saute'] }, { name: 'Empty', moves: [] }, 7];
    const state = parseSave(JSON.stringify({ version: 2, savedRoutines, routineName: 'Missing' }), MOVE_KINDS, ENDING_IDS, TRACK_IDS)!;
    expect(state.savedRoutines).toEqual([{ name: 'Good', moves: ['saute'], ending: DEFAULT_ENDING, track: DEFAULT_TRACK }]);
    expect(state.routineName).toBeNull();
  });

  it('rejects things that are not saves', () => {
    for (const text of [null, '', 'nope', '[]', '{}', '{"version":99}']) expect(parseSave(text, MOVE_KINDS, ENDING_IDS, TRACK_IDS)).toBeNull();
  });

  it('repairs damaged saves', () => {
    const state = parseSave(
      JSON.stringify({ version: 1, money: -5, students: [{ id: 'mei', xp: { turn: 'lots', leap: 1e9 } }], routine: ['saute', 'moonwalk', 4], medals: { village: 'tin' } }),
      MOVE_KINDS,
      ENDING_IDS,
      TRACK_IDS,
    )!;
    expect(state.money).toBe(0);
    expect(state.students).toHaveLength(4);
    expect(state.students.find((s) => s.id === 'mei')!.xp.leap).toBe(MAX_XP);
    expect(state.routine).toEqual(['saute']);
    expect(state.medals).toEqual({});
  });
});
