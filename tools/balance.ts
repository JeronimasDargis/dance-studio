/**
 * Plays thousands of simulated performances to check the difficulty curve. Run with `npm run balance`, or one part
 * of it with `npm run balance -- routines`, `game`, `stuck` or `steps`.
 */
import { entryProblem, isUnlocked, medalFor, settleCompetition, skillLevel, train, trainingCost, xpForLevel, type GameState } from '../src/core/progression';
import { createRng, mixSeed } from '../src/core/rng';
import { hasRoom, OPEN_PLACES } from '../src/core/routine';
import { newGame } from '../src/core/save';
import { judgePerformance, likelyScore } from '../src/core/scoring';
import { OUTCOMES, SKILLS, TRICK_TYPES, type Outcome, type Skill, type Student } from '../src/core/types';
import { COMPETITIONS } from '../src/data/competitions';
import { MOVES, typeOf, type MoveDefinition } from '../src/data/moves';

/**
 * The highest-scoring routine on paper, with at least one of each trick and no repeats.
 * Dances as many steps as score best, or exactly `steps` of them if given.
 */
function bestRoutine(students: readonly Student[], steps?: number): MoveDefinition[] {
  const worth = new Map(MOVES.map((m) => [m, likelyScore([m], students)]));
  const ranked = [...MOVES].sort((a, b) => worth.get(b)! - worth.get(a)!);
  const must = TRICK_TYPES.map((t) => ranked.find((m) => m.type === t)!);
  if (steps !== undefined) must.push(...ranked.filter((m) => m.type === 'step').slice(0, steps));
  const routine = [...must];
  for (const move of ranked) {
    if (must.includes(move) || (steps !== undefined && move.type === 'step')) continue;
    if (hasRoom(routine.map((m) => m.id), move.type, typeOf)) routine.push(move);
  }
  return routine;
}
const ofDifficulty = (...ds: number[]) => ds.map((d, i) => MOVES.find((m) => m.difficulty === d && m.type === TRICK_TYPES[i % 3])!);

function summarise(label: string, students: readonly Student[], routine: readonly MoveDefinition[], runs = 1500) {
  const counts: Record<Outcome, number> = { clean: 0, wobble: 0, stumble: 0, fall: 0 };
  const scores: number[] = [];
  let timingCost = 0;
  for (let i = 0; i < runs; i++) {
    const r = judgePerformance(routine, students, mixSeed(i, 77));
    scores.push(r.score);
    timingCost += r.timingCost;
    for (const m of r.moves) for (const o of m.outcomes) counts[o]++;
  }
  const cost = timingCost / runs;
  scores.sort((a, b) => a - b);
  const at = (q: number) => scores[Math.floor(q * (runs - 1))];
  const all = runs * routine.length * students.length;
  console.log(
    `${label.padEnd(44)} median ${String(at(0.5)).padStart(4)}  (10-90%: ${at(0.1)}-${at(0.9)})  ` +
      OUTCOMES.map((o) => `${o} ${((counts[o] / all) * 100).toFixed(0)}%`).join('  ') +
      `  lost to timing ${cost.toFixed(0)}`,
  );
}

const start = newGame(1).students;
const team = (level: number, timing = level): Student[] =>
  start.map((s) => ({ id: s.id, xp: { turn: xpForLevel(level), leap: xpForLevel(level), jump: xpForLevel(level), timing: xpForLevel(timing) } }));
const easy = ofDifficulty(1, 1, 1, 2, 2, 2, 3, 3);
const middle = ofDifficulty(4, 4, 4, 5, 5, 5, 6, 6);
const hard = ofDifficulty(10, 10, 10, 9, 9, 9, 8, 8);

function routines() {
  console.log('\nSame routine, different teams');
  for (const [name, routine] of [['easy', easy], ['middling', middle], ['hard', hard]] as const) {
    summarise(`${name} routine, starting team`, start, routine);
    for (const level of [6, 10, 15, 20]) summarise(`${name} routine, level ${level} team`, team(level), routine);
  }
  console.log('\nWhat timing alone is worth: level 10 moves, best routine');
  for (const timing of [1, 5, 10, 15, 20]) summarise(`timing level ${timing}`, team(10, timing), bestRoutine(team(10, timing)));
  console.log('\nBest routine on paper for each team');
  summarise('starting team', start, bestRoutine(start));
  for (const level of [4, 6, 8, 10, 12, 14, 16, 18, 20]) summarise(`level ${level} team`, team(level), bestRoutine(team(level)));
}

/** Someone who picks sensible routines and spends all their money on the weakest skills. */
function playThrough(seed: number, trains: boolean, steps?: number) {
  let state: GameState = { ...newGame(seed), routine: [] };
  const firstGold: number[] = [];
  const firstMedal: number[] = [];
  const entries = COMPETITIONS.map(() => 0);
  let danced = 0;
  let earlyMoney = 0;
  for (let n = 1; n <= 150; n++) {
    const routine = bestRoutine(state.students, steps);
    if (entryProblem(routine.map((m) => m.type))) throw new Error('bad routine');
    const likely = likelyScore(routine, state.students);
    let pick = 0;
    COMPETITIONS.forEach((c, i) => {
      if (isUnlocked(state, COMPETITIONS, i) && state.money >= c.entryFee && likely >= c.targets.bronze) pick = i;
    });
    entries[pick]++;
    danced += routine.filter((m) => m.type === 'step').length;
    const result = judgePerformance(routine, state.students, mixSeed(seed, n));
    const settled = settleCompetition(state, COMPETITIONS[pick], result);
    if (n <= 3) earlyMoney += settled.reward.prize;
    const medal = medalFor(result.score, COMPETITIONS[pick]);
    if (medal) firstMedal[pick] ??= n;
    if (medal === 'gold') firstGold[pick] ??= n;
    state = settled.state;
    if (medal === 'gold' && pick === COMPETITIONS.length - 1) return { n, firstMedal, firstGold, entries, earlyMoney, steps: danced / n };
    while (trains) {
      const reserve = COMPETITIONS[pick].entryFee;
      let best: { id: string; type: Skill; cost: number } | undefined;
      for (const s of state.students) {
        for (const type of SKILLS) {
          const cost = trainingCost(s.xp[type]);
          if (skillLevel(s.xp[type]) < 20 && cost <= state.money - reserve && (!best || cost < best.cost)) best = { id: s.id, type, cost };
        }
      }
      if (!best) break;
      state = train(state, best.id, best.type);
    }
  }
  return { n: Infinity, firstMedal, firstGold, entries, earlyMoney, steps: danced / 150 };
}
const median = (xs: number[]) => {
  const s = [...xs].map((x) => x ?? Infinity).sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};
function game() {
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
}

/**
 * Can anyone get stuck? A studio with no money, which never trains, enters the free competition
 * with the same routine until it wins a medal.
 */
function stuck() {
  console.log('\nNobody gets stuck: £0, no training, free competition only (2,000 studios each)');
  const random = (rng: () => number) => {
    // Eight moves picked blindly, with one of each type so the judges accept it.
    const pick = (from: readonly MoveDefinition[]) => from[Math.floor(rng() * from.length)];
    const routine = TRICK_TYPES.map((t) => pick(MOVES.filter((m) => m.type === t)));
    while (routine.length < OPEN_PLACES) routine.push(pick(MOVES));
    return routine;
  };
  const hopeless: [string, (seed: number) => MoveDefinition[]][] = [
    ['sensible routine, step places used', () => bestRoutine(start)],
    ['sensible routine, eight moves', () => bestRoutine(start, 0)],
    ['easiest moves only', () => easy],
    ['eight moves picked at random', (seed) => random(createRng(seed))],
    ['hardest moves only', () => hard],
  ];
  for (const [label, choose] of hopeless) {
    const waits = Array.from({ length: 2000 }, (_, i) => {
      const seed = mixSeed(i, 5);
      const routine = choose(seed);
      let state: GameState = { ...newGame(seed), money: 0 };
      for (let n = 1; n <= 300; n++) {
        const settled = settleCompetition(state, COMPETITIONS[0], judgePerformance(routine, state.students, mixSeed(seed, n)));
        if (settled.reward.medal) return n;
        state = settled.state;
      }
      return Infinity;
    }).sort((a, b) => a - b);
    console.log(`  ${label.padEnd(36)} first medal after ${waits[1000]} (median), ${waits[1980]} (99 in 100), ${waits[1999]} (worst)`);
  }
  console.log('  Unluckiest possible studio, chance of a medal next time after missing every one so far:');
  for (const missed of [0, 5, 10, 15, 20]) {
    let students = start;
    for (let n = 1; n <= missed; n++) {
      const state: GameState = { ...newGame(1), students };
      students = settleCompetition(state, COMPETITIONS[0], judgePerformance(bestRoutine(start), students, mixSeed(4, n))).state.students;
    }
    const wins = Array.from({ length: 4000 }, (_, i) => medalFor(judgePerformance(bestRoutine(start), students, mixSeed(i, 6)).score, COMPETITIONS[0])).filter(Boolean).length;
    console.log(`    ${String(missed).padStart(2)} missed: ${((wins / 4000) * 100).toFixed(1)}%`);
  }
}

/** Are steps worth dancing? Up to two fit beside eight tricks; each one after that replaces a trick. */
function steps() {
  console.log('\nBest routine with a set number of steps (average score, and share of what eight tricks alone would score)');
  for (const [name, students] of [['starting team', start], ...[4, 6, 8, 10, 14, 20].map((l) => [`level ${l} team`, team(l)] as const)] as const) {
    const score = (n?: number) => likelyScore(bestRoutine(students, n), students);
    const free = bestRoutine(students).filter((m) => m.type === 'step').length;
    console.log(`  ${name.padEnd(15)} ${[0, 1, 2, 3, 4].map((n) => `${n} steps ${String(score(n)).padStart(4)} (${Math.round((score(n) / score(0)) * 100)}%)`).join('   ')}   best choice uses ${free}`);
  }
  console.log('\nCompetitions to win the final, always dancing a set number of steps (300 players who train)');
  for (const n of [0, 1, 2, 3, undefined]) {
    const rng = createRng(9);
    const runs = Array.from({ length: 300 }, () => playThrough(Math.floor(rng() * 1e9), true, n));
    console.log(`  ${n === undefined ? 'whatever scores best' : `${n} steps`}: ${median(runs.map((r) => r.n))}, dancing ${(runs.reduce((sum, r) => sum + r.steps, 0) / runs.length).toFixed(1)} steps on average`);
  }
}

/** The project has no Node types, and this is all it needs from them. */
declare const process: { argv: string[] };
const parts = { routines, game, stuck, steps };
const wanted = process.argv.slice(2).filter((a) => a in parts) as (keyof typeof parts)[];
for (const part of wanted.length ? wanted : (Object.keys(parts) as (keyof typeof parts)[])) parts[part]();
