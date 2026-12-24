/**
 * Plays thousands of simulated performances to check the difficulty curve. Run with `npm run balance`, or one part
 * of it with `npm run balance -- routines`, `game`, `stuck`, `steps`, `team`, `groups`, `studio` or `rehearsals`.
 */
import { finishRehearsal, fillRegister, openRegister } from '../src/core/attendance';
import { changeWork, createGroup, dancersIn, deleteGroup, editGroup, MAIN, MAX_IN_GROUP } from '../src/core/groups';
import { groupKnowledge, knowsAll } from '../src/core/knowledge';
import { entryProblem, isUnlocked, medalFor, settleCompetition, skillLevel, train, trainingCost, xpForLevel, type GameState } from '../src/core/progression';
import { createRng, mixSeed } from '../src/core/rng';
import { hasRoom, OPEN_PLACES } from '../src/core/routine';
import { newGame } from '../src/core/save';
import { judgePerformance, likelyScore, sizeMultiplier } from '../src/core/scoring';
import { dismiss, hire, hireCost, MAX_STUDIO } from '../src/core/team';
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

/** How a player runs their team: how many they want, and the competition after which they start hiring. */
interface Plan {
  size: number;
  from: number;
  /** Sub-groups to consider, as lists of ids. Whichever scores best performs, the main group included unless `neverMain` is set. */
  squads?: (state: GameState) => string[][];
  neverMain?: boolean;
  /** After the tenth, whether hires come before classes or wait until the main group has nothing left to learn. */
  extras?: 'first' | 'last';
  /** Puts the ten strongest in the main group before every competition. */
  bestTen?: boolean;
  /** Plays on at least this long, to see how long a studio takes to fill. */
  until?: number;
  /**
   * How they go about teaching a new dance: `never`, one rehearsal and on to the competition, or as many as it takes
   * until nobody has it to learn. Left out, everyone always knows every dance.
   */
  rehearses?: 'never' | 'once' | 'until';
  /** Stops at the final, as somebody without a plan does. */
  stops?: boolean;
  /** The classes worth paying for. Everything, if left out. */
  classes?: (state: GameState, student: Student, skill: Skill) => boolean;
}

/** Puts whichever group is likely to score best on stage, using the game's own rules for groups. */
function choosePerformers(state: GameState, { squads, neverMain }: Plan): GameState {
  if (!squads) return state;
  const main = state.active === MAIN ? state : deleteGroup(state, state.active);
  const options = squads(main).map((ids) => createGroup(main, 'Squad', ids));
  if (!neverMain) options.unshift(main);
  return options.reduce((a, b) => (likelyBest(dancersIn(b)) > likelyBest(dancersIn(a)) ? b : a));
}

const likelyBest = (students: readonly Student[]) => likelyScore(bestRoutine(students), students);

const mainOf = (state: GameState) => dancersIn(state, state);

/** Puts the ten who do best alone in the main group. */
function pickTen(state: GameState): GameState {
  if (state.students.length <= MAX_IN_GROUP) return state;
  const worth = new Map(state.students.map((s) => [s.id, likelyBest([s])]));
  return editGroup(state, MAIN, '', [...worth.keys()].sort((a, b) => worth.get(b)! - worth.get(a)!).slice(0, MAX_IN_GROUP));
}

/** Lets the least useful dancers go until `size` are left. */
function cutTo(state: GameState, size: number): GameState {
  while (state.students.length > size) {
    const without = state.students.map((s) => dismiss(state, s.id));
    state = without.reduce((a, b) => (likelyBest(b.students) > likelyBest(a.students) ? b : a));
  }
  return state;
}

/**
 * Someone who picks sensible routines and spends all their money on the weakest skills. With a plan they also hire,
 * one at a time: they save for the next once the last is raising the score. A plan plays on after winning the final,
 * to show where each choice ends up.
 */
function playThrough(seed: number, trains: boolean, steps?: number, plan?: Plan) {
  let state: GameState = { ...newGame(seed), routine: [] };
  if (plan) state = cutTo(state, plan.size);
  const likelyAt: number[] = [];
  const hires: { id: string; at: number; change: number; paysAt?: number }[] = [];
  const firstGold: number[] = [];
  const firstMedal: number[] = [];
  const entries = COMPETITIONS.map(() => 0);
  let danced = 0;
  let earlyMoney = 0;
  let won = Infinity;
  let small = 0;
  let prizes = 0;
  let rehearsals = 0;
  let newDances = 0;
  let unready = 0;
  /** The competition after which the studio first had this many dancers. */
  const grewTo: number[] = [];
  for (let n = 1; n <= 150; n++) {
    if (plan?.bestTen) state = pickTen(state);
    if (plan) state = choosePerformers(state, plan);
    const dancers = dancersIn(state);
    if (won === Infinity && dancers.length < state.students.length) small++;
    const routine = bestRoutine(dancers, steps);
    if (entryProblem(routine.map((m) => m.type))) throw new Error('bad routine');
    if (plan?.rehearses) {
      state = changeWork(state, { routine: routine.map((m) => m.id) });
      const ready = () => groupKnowledge(state).every(knowsAll);
      if (won === Infinity && !ready()) newDances++;
      for (let k = 0; plan.rehearses !== 'never' && !ready() && k < (plan.rehearses === 'once' ? 1 : 50); k++) {
        state = finishRehearsal(fillRegister(openRegister(state)));
        if (won === Infinity) rehearsals++;
      }
      if (won === Infinity && !ready()) unready++;
    }
    const knowledge = plan?.rehearses ? groupKnowledge(state) : undefined;
    const likely = likelyScore(routine, dancers, knowledge);
    likelyAt[n] = likely;
    let pick = 0;
    COMPETITIONS.forEach((c, i) => {
      if (isUnlocked(state, COMPETITIONS, i) && state.money >= c.entryFee && likely >= c.targets.bronze) pick = i;
    });
    entries[pick]++;
    danced += routine.filter((m) => m.type === 'step').length;
    const result = judgePerformance(routine, dancers, mixSeed(seed, n), knowledge);
    const settled = settleCompetition(state, COMPETITIONS[pick], result);
    if (won === Infinity) prizes += settled.reward.prize;
    if (n <= 3) earlyMoney += settled.reward.prize;
    const medal = medalFor(result.score, COMPETITIONS[pick]);
    if (medal) firstMedal[pick] ??= n;
    if (medal === 'gold') firstGold[pick] ??= n;
    state = settled.state;
    if (medal === 'gold' && pick === COMPETITIONS.length - 1) won = Math.min(won, n);
    if (won < Infinity && n >= (plan && !plan.stops ? (plan.until ?? 50) : 0)) return { n: won, firstMedal, firstGold, entries, earlyMoney, steps: danced / n, likelyAt, hires, small, prizes, grewTo, rehearsals, newDances, unready };
    const reserve = COMPETITIONS[pick].entryFee;
    let saving = 0;
    const last = hires.at(-1);
    if (last && !last.paysAt && likelyBest(mainOf(state)) > likelyBest(mainOf(state).filter((s) => s.id !== last.id))) last.paysAt = n;
    if (plan && n >= plan.from && state.students.length < plan.size) {
      const extra = state.students.length >= MAX_IN_GROUP;
      const learnt = () => mainOf(state).every((s) => SKILLS.every((skill) => skillLevel(s.xp[skill]) >= 20));
      if (extra ? plan.extras === 'first' || learnt() : !last || last.paysAt) {
        const cost = hireCost(state.students.length);
        if (state.money - reserve >= cost) {
          const before = likelyBest(mainOf(state));
          state = hire(state);
          hires.push({ id: state.students.at(-1)!.id, at: n, change: likelyBest(mainOf(state)) / before - 1 });
          grewTo[state.students.length] = n;
        } else saving = cost;
      }
    }
    while (trains && !saving) {
      let best: { id: string; type: Skill; cost: number } | undefined;
      for (const s of state.students) {
        for (const type of SKILLS) {
          if (plan?.classes && !plan.classes(state, s, type)) continue;
          const cost = trainingCost(s.xp[type]);
          if (skillLevel(s.xp[type]) < 20 && cost <= state.money - reserve && (!best || cost < best.cost)) best = { id: s.id, type, cost };
        }
      }
      if (!best) break;
      state = train(state, best.id, best.type);
    }
  }
  return { n: Infinity, firstMedal, firstGold, entries, earlyMoney, steps: danced / 150, likelyAt, hires, small, prizes, grewTo, rehearsals, newDances, unready };
}
const median = (xs: number[]) => {
  const s = [...xs].map((x) => x ?? Infinity).sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};
const players = (count: number, plan?: Plan) => {
  const rng = createRng(9);
  return Array.from({ length: count }, () => playThrough(Math.floor(rng() * 1e9), true, undefined, plan));
};

/** What the size of the team is worth, what hiring costs, and how long each choice takes to win the final. */
function teamSizes() {
  console.log('\nTeam size: the score is the average dancer times the size bonus');
  for (let size = 1; size <= MAX_IN_GROUP; size++) {
    const students = (level: number) => Array.from({ length: size }, (_, i) => ({ ...team(level)[0], id: `s${i}` }));
    const beginner = { ...newGame(1).students[0], id: 'new', xp: { turn: 0, leap: 0, jump: 0, timing: 0 } };
    const scores = [6, 12, 20].map((l) => {
      const joined = size < MAX_IN_GROUP ? ` (${likelyBest([...students(l), beginner])} with a beginner)` : '';
      return `level ${l}: ${likelyBest(students(l))}${joined}`;
    });
    console.log(`  ${String(size).padStart(2)}  x${sizeMultiplier(size).toFixed(2)}  next hire ${size < MAX_IN_GROUP ? `£${hireCost(size)}` : 'none'}`.padEnd(32) + scores.join('   '));
  }
  console.log('\nLetting the weakest go, starting team: ' + [4, 3, 2, 1].map((n) => `${n} left ${likelyBest(cutTo(newGame(1), n).students)}`).join(', '));
  console.log('  How weak the fourth dancer must be, next to three others, before the team does better without them:');
  for (const level of [4, 8, 12, 16, 20]) {
    const three = team(level).slice(0, 3);
    const alone = likelyBest(three);
    let worst = 1;
    while (worst < level && likelyBest([...three, team(worst)[3]]) < alone) worst++;
    console.log(`    three at level ${String(level).padStart(2)}: ${worst === 1 ? 'never, even at level 1' : `below level ${worst}`}`);
  }
  const count = 100;
  const four = players(count, { size: 4, from: 1 });
  const mark = [5, 10, 15, 20, 25, 30, 40, 50];
  const typical = (runs: typeof four, n: number) => median(runs.map((r) => r.likelyAt[n] ?? Infinity));
  console.log(`\nCompetitions to win the final (median of ${count} players who train), and likely score after ${mark.join(', ')}`);
  const plans: [string, Plan][] = [
    ['cut to 1', { size: 1, from: 1 }], ['cut to 2', { size: 2, from: 1 }], ['cut to 3', { size: 3, from: 1 }], ['stay at 4', { size: 4, from: 1 }],
    ...[1, 8, 15].flatMap((from) => [5, 7, 10].map((size): [string, Plan] => [`grow to ${size}, hiring from ${from}`, { size, from }])),
  ];
  for (const [label, plan] of plans) {
    const runs = players(count, plan);
    const wins = runs.map((r) => r.n).sort((a, b) => a - b);
    const hires = runs.flatMap((r) => r.hires);
    const paid = hires.filter((x) => x.paysAt);
    let line = `  ${label.padEnd(27)} ${wins[count / 2]} (10-90%: ${wins[count * 0.1]}-${wins[count * 0.9]})  ${mark.map((n) => typical(runs, n)).join(' ')}`;
    if (hires.length) {
      const level = Array.from({ length: 50 }, (_, i) => i + 1).find((n) => n > plan.from + 1 && typical(runs, n) >= typical(four, n) && typical(four, n) < Infinity);
      line += `  a hire changes the score ${(median(hires.map((x) => x.change)) * 100).toFixed(0)}% at first (${Math.round((hires.filter((x) => x.change < 0).length / hires.length) * 100)}% of hires lower it), raises it after ${median(paid.map((x) => x.paysAt! - x.at))}, level with staying at 4 at ${level ?? 'no point in 50'}`;
    }
    console.log(line);
  }
}

/** Does a sub-group win sooner than the whole team, and is hiring still worth it once there are sub-groups? */
function groups() {
  const count = 40;
  /** The strongest few in each size asked for, biggest first. */
  const best = (...sizes: number[]) => (state: GameState) =>
    sizes.filter((n) => n < state.students.length).map((n) => {
      state = cutTo(state, n);
      return state.students.map((s) => s.id);
    });
  /** The same few throughout: the ones who are strongest when the studio opens. */
  const cores = best(3, 2, 1)(newGame(1));
  const core = (n: number) => cores[3 - n];
  /** One group for each kind of trick, sharing the team out in the order they joined. */
  const specialists = (state: GameState) => TRICK_TYPES.map((_, i) => state.students.filter((_, n) => n % 3 === i).map((s) => s.id)).filter((ids) => ids.length);
  const trickOf = (state: GameState, s: Student) => TRICK_TYPES[state.students.indexOf(s) % 3];
  const plans: [string, Plan][] = [
    ['main group only, 4 dancers', { size: 4, from: 1 }],
    ['main group only, growing to 7', { size: 7, from: 8 }],
    ['main group only, growing to 10', { size: 10, from: 8 }],
    ...[1, 2, 3].map((n): [string, Plan] => [`same strongest ${n}, all the money on them`, { size: 4, from: 1, squads: () => [core(n)], neverMain: true, classes: (_, s) => core(n).includes(s.id) }]),
    ...[1, 2, 3].map((n): [string, Plan] => [`the same, whole team when it does better (${n})`, { size: 4, from: 1, squads: () => [core(n)], classes: (_, s) => core(n).includes(s.id) }]),
    ['train all, whichever few score best', { size: 4, from: 1, squads: best(3, 2, 1) }],
    ['the same, growing to 7', { size: 7, from: 8, squads: best(6, 5, 4, 3) }],
    ['the same, growing to 10', { size: 10, from: 8, squads: best(9, 7, 5, 4) }],
    ...TRICK_TYPES.map((trick): [string, Plan] => [`whole team trains only ${trick} and timing`, { size: 4, from: 1, classes: (_, _s, skill) => skill === trick || skill === 'timing' }]),
    ...[2, 3].map((n): [string, Plan] => [`${n} leap specialists only`, { size: 4, from: 1, squads: () => [core(n)], neverMain: true, classes: (_, s, skill) => core(n).includes(s.id) && (skill === 'leap' || skill === 'timing') }]),
    ...[6, 9].map((size): [string, Plan] => [`3 specialist groups from ${size}, best one goes`, { size, from: 1, squads: specialists, neverMain: true, classes: (state, s, skill) => skill === 'timing' || skill === trickOf(state, s) }]),
    ...[6, 9].map((size): [string, Plan] => [`the same, whole team too (${size})`, { size, from: 1, squads: specialists, classes: (state, s, skill) => skill === 'timing' || skill === trickOf(state, s) }]),
  ];
  const mark = [5, 10, 15, 20, 25, 30, 40, 50];
  console.log(`\nCompetitions to win the final (median of ${count} players who train), share danced by a sub-group, and likely score after ${mark.join(', ')}`);
  // `npm run balance -- groups 2/4` does the second quarter of them, to share the work between runs.
  const [share, shares] = (process.argv.find((a) => /^\d+\/\d+$/.test(a)) ?? '1/1').split('/').map(Number);
  for (const [label, plan] of plans.filter((_, i) => i % shares === share - 1)) {
    const runs = players(count, plan);
    const wins = runs.map((r) => r.n).sort((a, b) => a - b);
    const danced = runs.reduce((sum, r) => sum + Math.min(r.n, 150), 0);
    console.log(
      `  ${label.padEnd(48)} ${String(wins[count / 2]).padStart(8)} (10-90%: ${wins[count * 0.1]}-${wins[count * 0.9]})  ${String(Math.round((runs.reduce((sum, r) => sum + r.small, 0) / danced) * 100)).padStart(3)}%  ` +
        mark.map((n) => median(runs.map((r) => r.likelyAt[n]))).join(' '),
    );
  }
}

/** What a bigger studio costs, how long it takes to fill, and whether it changes the road to the final. */
function studio() {
  const costs = Array.from({ length: MAX_STUDIO - 4 }, (_, i) => hireCost(i + 4));
  console.log(`\nHiring from 4 to ${MAX_STUDIO}: ${costs.map((c, i) => `${i + 5}th £${c}`).join(', ')}`);
  console.log(`  up to ${MAX_IN_GROUP}: £${costs.slice(0, MAX_IN_GROUP - 4).reduce((a, b) => a + b, 0)}, after that: £${costs.slice(MAX_IN_GROUP - 4).reduce((a, b) => a + b, 0)}`);
  const inMain = (state: GameState, s: Student) => state.lineUp.includes(s.id);
  const full = { size: MAX_STUDIO, from: 8, until: 100 };
  const plans: [string, Plan][] = [
    ['4 dancers', { size: 4, from: 1 }],
    ['10 dancers', { size: 10, from: 8 }],
    [`${MAX_STUDIO}, extras once the main group is trained`, { ...full, extras: 'last', classes: inMain }],
    [`${MAX_STUDIO} as soon as possible, main group trained`, { ...full, extras: 'first', classes: inMain }],
    [`${MAX_STUDIO} as soon as possible, all trained, best ten go`, { ...full, extras: 'first', bestTen: true }],
  ];
  const mark = [10, 20, 30, 40, 50];
  console.log(`Competitions to win the final (median of 40 players who train), prizes won by then, competitions before reaching 10 and ${MAX_STUDIO} dancers, and likely score after ${mark.join(', ')}`);
  for (const [label, plan] of plans) {
    const runs = players(40, plan);
    const wins = runs.map((r) => r.n).sort((a, b) => a - b);
    console.log(
      `  ${label.padEnd(50)} ${wins[20]} (10-90%: ${wins[4]}-${wins[36]})  £${median(runs.map((r) => r.prizes))}  ` +
        `${[MAX_IN_GROUP, MAX_STUDIO].map((k) => median(runs.map((r) => r.grewTo[k]))).join(' / ').replaceAll('Infinity', 'never')}  ${mark.map((n) => median(runs.map((r) => r.likelyAt[n]))).join(' ')}`,
    );
  }
}

/** What it is worth to rehearse, and to keep on until everyone has been there. */
function rehearsals() {
  console.log('\nShare of the usual score, by how many of the group do not know the dance');
  for (const level of [3, 6, 10, 15, 20]) {
    const dancers = team(level);
    const routine = bestRoutine(dancers);
    const share = (lost: number) => likelyScore(routine, dancers, dancers.map((_, i) => ({ moves: routine.map(() => i >= lost), ending: true }))) / likelyScore(routine, dancers);
    console.log(`  level ${String(level).padStart(2)}: ${[1, 2, 3, 4].map((n) => `${n} of 4 ${Math.round(share(n) * 100)}%`).join('   ')}`);
  }
  const ways: [string, Plan['rehearses']][] = [['everyone always knows it, as before', undefined], ['one rehearsal of each new dance', 'once'], ['rehearses until everyone knows it', 'until'], ['never rehearses', 'never']];
  console.log('\nCompetitions to win the final (players who train), up to the final: new or changed dances, rehearsals, and competitions with somebody confused');
  for (const [size, count] of [[4, 300], [10, 60]]) {
    for (const [label, rehearses] of ways) {
      const runs = players(count, { size, from: size === 4 ? 1 : 8, stops: true, rehearses });
      const wins = runs.map((r) => r.n).sort((a, b) => a - b);
      const typical = (of: (r: (typeof runs)[number]) => number) => median(runs.map(of));
      console.log(`  ${`${size} dancers, ${label}`.padEnd(48)} ${String(wins[count / 2]).padStart(3)} (10-90%: ${wins[count * 0.1]}-${wins[count * 0.9]})  ${rehearses ? `${typical((r) => r.newDances)} new, ${typical((r) => r.rehearsals)} rehearsals, ${typical((r) => r.unready)} with somebody confused` : ''}`);
      if (rehearses === 'never') console.log(`      first medal at each competition: ${COMPETITIONS.map((c, i) => `${c.name} ${typical((r) => r.firstMedal[i])}`).join(', ')}`.replaceAll('Infinity', 'never'));
    }
  }
}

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
  const alone = cutTo(newGame(1), 1).students;
  const beginner: Student[] = [{ ...start[0], xp: { turn: 0, leap: 0, jump: 0, timing: 0 } }];
  let crowd: GameState = newGame(1);
  while (crowd.students.length < MAX_IN_GROUP) crowd = hire({ ...crowd, money: 1e4 });
  const hopeless: [string, (seed: number) => MoveDefinition[], Student[]?][] = [
    ['sensible routine, step places used', () => bestRoutine(start)],
    ['sensible routine, eight moves', () => bestRoutine(start, 0)],
    ['easiest moves only', () => easy],
    ['eight moves picked at random', (seed) => random(createRng(seed))],
    ['hardest moves only', () => hard],
    ['ten dancers, all untrained', () => bestRoutine(crowd.students), crowd.students],
    ['ten dancers, random moves', (seed) => random(createRng(seed)), crowd.students],
    ['one dancer left', () => bestRoutine(alone), alone],
    ['one dancer left, eight moves', () => bestRoutine(alone, 0), alone],
    ['one dancer left, random moves', (seed) => random(createRng(seed)), alone],
    ['one dancer left, hardest moves', () => hard, alone],
    ['one new hire left', () => bestRoutine(beginner), beginner],
    ['one new hire left, random moves', (seed) => random(createRng(seed)), beginner],
  ];
  for (const [label, choose, students = start] of hopeless) {
    const waits = Array.from({ length: 2000 }, (_, i) => {
      const seed = mixSeed(i, 5);
      const routine = choose(seed);
      let state: GameState = { ...newGame(seed), money: 0, students, lineUp: students.map((s) => s.id) };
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
      const state: GameState = { ...newGame(1), students, lineUp: students.map((s) => s.id) };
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
const parts = { routines, game, stuck, steps, team: teamSizes, groups, studio, rehearsals };
const wanted = process.argv.slice(2).filter((a) => a in parts) as (keyof typeof parts)[];
for (const part of wanted.length ? wanted : (Object.keys(parts) as (keyof typeof parts)[])) parts[part]();
