import { describe, expect, it } from 'vitest';
import { createRng, mixSeed } from '../src/core/rng';
import { addMove, MAX_ROUTINE, removeMove, reorderMove } from '../src/core/routine';
import { newGame, parseSave, serialise } from '../src/core/save';
import {
  addXp, entryProblem, isUnlocked, MAX_LEVEL, MAX_XP, medalFor, settleCompetition, skillLevel, train, trainingCost, TRAINING_XP, xpEarned, xpForLevel,
} from '../src/core/progression';
import { judgePerformance, likelyScore, movePoints, outcomeChances, OUTCOME_SHARE, repeatShare, rollOutcome } from '../src/core/scoring';
import { OUTCOMES, type Outcome, type Student } from '../src/core/types';
import { COMPETITIONS } from '../src/data/competitions';
import { getMove, MOVE_IDS } from '../src/data/moves';

const team = (level: number): Student[] =>
  ['a', 'b', 'c', 'd'].map((id) => ({ id, xp: { turn: xpForLevel(level), leap: xpForLevel(level), jump: xpForLevel(level) } }));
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
      move.outcomes.forEach((o, i) => expect(move.points[i]).toBe(Math.round(move.available * OUTCOME_SHARE[o])));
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
    const done = { ...newGame(1), money: 999, students: [{ id: 'mei', xp: { turn: MAX_XP, leap: 0, jump: 0 } }] };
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
      expect(after.students[i].xp.turn).toBe(s.xp.turn + reward.xp[i].turn);
      expect(reward.xp[i].turn).toBeGreaterThan(0);
    });
  });

  it('keeps the best medal and opens the next competition', () => {
    const state = newGame(1);
    expect(isUnlocked(state, COMPETITIONS, 0)).toBe(true);
    expect(isUnlocked(state, COMPETITIONS, 1)).toBe(false);
    const score = (n: number) => ({ moves: [], score: n, perfectScore: n });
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
});

describe('routine editing', () => {
  it('adds, inserts, reorders and removes without changing the original', () => {
    const start = ['a', 'b', 'c'];
    expect(addMove(start, 'x')).toEqual(['a', 'b', 'c', 'x']);
    expect(addMove(start, 'x', 1)).toEqual(['a', 'x', 'b', 'c']);
    expect(reorderMove(start, 0, 2)).toEqual(['b', 'c', 'a']);
    expect(reorderMove(start, 2, 0)).toEqual(['c', 'a', 'b']);
    expect(removeMove(start, 1)).toEqual(['a', 'c']);
    expect(start).toEqual(['a', 'b', 'c']);
  });

  it('stops at the limit', () => {
    const full = Array<string>(MAX_ROUTINE).fill('a');
    expect(addMove(full, 'b')).toEqual(full);
  });
});

describe('saving', () => {
  it('survives a round trip', () => {
    const state = { ...newGame(12), money: 345, routine: ['saute', 'saute'], medals: { village: 'silver' as const }, competitionsDanced: 3 };
    expect(parseSave(serialise(state), MOVE_IDS)).toEqual(state);
  });

  it('rejects things that are not saves', () => {
    for (const text of [null, '', 'nope', '[]', '{}', '{"version":99}']) expect(parseSave(text, MOVE_IDS)).toBeNull();
  });

  it('repairs damaged saves', () => {
    const state = parseSave(
      JSON.stringify({ version: 1, money: -5, students: [{ id: 'mei', xp: { turn: 'lots', leap: 1e9 } }], routine: ['saute', 'moonwalk', 4], medals: { village: 'tin' } }),
      MOVE_IDS,
    )!;
    expect(state.money).toBe(0);
    expect(state.students).toHaveLength(4);
    expect(state.students.find((s) => s.id === 'mei')!.xp.leap).toBe(MAX_XP);
    expect(state.routine).toEqual(['saute']);
    expect(state.medals).toEqual({});
  });
});
