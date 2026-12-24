/** Plays thousands of simulated performances to check the difficulty curve. Run with `npm run balance`. */
import { entryProblem, isUnlocked, medalFor, settleCompetition, skillLevel, train, trainingCost, xpForLevel, type GameState } from '../src/core/progression';
import { createRng, mixSeed } from '../src/core/rng';
import { MAX_ROUTINE } from '../src/core/routine';
import { newGame } from '../src/core/save';
import { judgePerformance, likelyScore } from '../src/core/scoring';
import { MOVE_TYPES, OUTCOMES, type MoveType, type Outcome, type Student } from '../src/core/types';
import { COMPETITIONS } from '../src/data/competitions';
import { MOVES, type MoveDefinition } from '../src/data/moves';

const expected = (students: readonly Student[], m: MoveDefinition) => likelyScore([m], students);

/** The highest-scoring routine on paper, with at least one of each type and no repeats. */
function bestRoutine(students: readonly Student[]): MoveDefinition[] {
  const ranked = [...MOVES].sort((a, b) => expected(students, b) - expected(students, a));
  const must = MOVE_TYPES.map((t) => ranked.find((m) => m.type === t)!);
  return [...must, ...ranked.filter((m) => !must.includes(m))].slice(0, MAX_ROUTINE);
}
const ofDifficulty = (...ds: number[]) => ds.map((d, i) => MOVES.find((m) => m.difficulty === d && m.type === MOVE_TYPES[i % 3])!);

function summarise(label: string, students: readonly Student[], routine: readonly MoveDefinition[], runs = 4000) {
  const counts: Record<Outcome, number> = { clean: 0, wobble: 0, stumble: 0, fall: 0 };
  const scores: number[] = [];
  for (let i = 0; i < runs; i++) {
    const r = judgePerformance(routine, students, mixSeed(i, 77));
    scores.push(r.score);
    for (const m of r.moves) for (const o of m.outcomes) counts[o]++;
  }
  scores.sort((a, b) => a - b);
  const at = (q: number) => scores[Math.floor(q * (runs - 1))];
  const all = runs * routine.length * students.length;
  console.log(
    `${label.padEnd(44)} median ${String(at(0.5)).padStart(4)}  (10-90%: ${at(0.1)}-${at(0.9)})  ` +
      OUTCOMES.map((o) => `${o} ${((counts[o] / all) * 100).toFixed(0)}%`).join('  '),
  );
}

const start = newGame(1).students;
const team = (level: number): Student[] => start.map((s) => ({ id: s.id, xp: { turn: xpForLevel(level), leap: xpForLevel(level), jump: xpForLevel(level) } }));
const easy = ofDifficulty(1, 1, 1, 2, 2, 2, 3, 3);
const middle = ofDifficulty(4, 4, 4, 5, 5, 5, 6, 6);
const hard = ofDifficulty(10, 10, 10, 9, 9, 9, 8, 8);

console.log('\nSame routine, different teams');
for (const [name, routine] of [['easy', easy], ['middling', middle], ['hard', hard]] as const) {
  summarise(`${name} routine, starting team`, start, routine);
  for (const level of [6, 10, 15, 20]) summarise(`${name} routine, level ${level} team`, team(level), routine);
}
console.log('\nBest routine on paper for each team');
summarise('starting team', start, bestRoutine(start));
for (const level of [4, 6, 8, 10, 12, 14, 16, 18, 20]) summarise(`level ${level} team`, team(level), bestRoutine(team(level)));

/** Someone who picks sensible routines and spends all their money on the weakest skills. */
function playThrough(seed: number, trains: boolean) {
  let state: GameState = { ...newGame(seed), routine: [] };
  const firstGold: number[] = [];
  const firstMedal: number[] = [];
  const entries = COMPETITIONS.map(() => 0);
  let earlyMoney = 0;
  for (let n = 1; n <= 150; n++) {
    const routine = bestRoutine(state.students);
    if (entryProblem(routine.map((m) => m.type))) throw new Error('bad routine');
    const likely = likelyScore(routine, state.students);
    let pick = 0;
    COMPETITIONS.forEach((c, i) => {
      if (isUnlocked(state, COMPETITIONS, i) && state.money >= c.entryFee && likely >= c.targets.bronze) pick = i;
    });
    entries[pick]++;
    const result = judgePerformance(routine, state.students, mixSeed(seed, n));
    const settled = settleCompetition(state, COMPETITIONS[pick], result);
    if (n <= 3) earlyMoney += settled.reward.prize;
    const medal = medalFor(result.score, COMPETITIONS[pick]);
    if (medal) firstMedal[pick] ??= n;
    if (medal === 'gold') firstGold[pick] ??= n;
    state = settled.state;
    if (medal === 'gold' && pick === COMPETITIONS.length - 1) return { n, firstMedal, firstGold, entries, earlyMoney };
    while (trains) {
      const reserve = COMPETITIONS[pick].entryFee;
      let best: { id: string; type: MoveType; cost: number } | undefined;
      for (const s of state.students) {
        for (const type of MOVE_TYPES) {
          const cost = trainingCost(s.xp[type]);
          if (skillLevel(s.xp[type]) < 20 && cost <= state.money - reserve && (!best || cost < best.cost)) best = { id: s.id, type, cost };
        }
      }
      if (!best) break;
      state = train(state, best.id, best.type);
    }
  }
  return { n: Infinity, firstMedal, firstGold, entries, earlyMoney };
}
const median = (xs: number[]) => {
  const s = [...xs].map((x) => x ?? Infinity).sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};
for (const trains of [true, false]) {
  const rng = createRng(9);
  const runs = Array.from({ length: 300 }, () => playThrough(Math.floor(rng() * 1e9), trains));
  console.log(`\nWhole game, ${trains ? 'spending prizes on training' : 'never training'} (median of 300 players)`);
  console.log(`  prize money from the first three competitions: £${median(runs.map((r) => r.earlyMoney))}`);
  COMPETITIONS.forEach((c, i) =>
    console.log(`  ${c.name.padEnd(28)} first medal at competition ${median(runs.map((r) => r.firstMedal[i]))}, first gold at ${median(runs.map((r) => r.firstGold[i]))}, entered ${median(runs.map((r) => r.entries[i]))} times`),
  );
  console.log(`  finished (gold at the last): ${median(runs.map((r) => r.n))} competitions`);
}
