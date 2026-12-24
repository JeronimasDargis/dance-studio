import { skillLevel, type CompetitionReward, type GameState } from '../core/progression';
import { sizeMultiplier, type PerformanceResult } from '../core/scoring';
import { activeGroup, dancersIn } from '../core/groups';
import { groupKnowledge, knowsAll } from '../core/knowledge';
import { profiles } from '../core/team';
import { timingGrade } from '../core/timing';
import { OUTCOMES, SKILLS, type Outcome, type Student } from '../core/types';
import { getProfile, type StudentProfile } from '../data/students';
import { COMPETITIONS, type Venue } from '../data/competitions';
import { getMove } from '../data/moves';
import type { App, Screen } from './app';
import { h, money, plural, points } from './dom';
import { listNames } from './knowing';
import { CONFUSED_MARK, CONFUSED_NAME, MEDAL_NAMES, OUTCOME_MARKS, OUTCOME_NAMES, SKILL_NAMES, TIMING_NAMES } from './labels';

export interface Settled {
  venue: Venue;
  reward: CompetitionReward;
  /** The team as they were before the experience was added. */
  before: GameState;
}

export interface Rehearsed {
  /** False if it was stopped before the end, when nobody learns anything. */
  finished: boolean;
  /** Ids of those who were away. */
  away: string[];
}

/** Results of a competition or a rehearsal, for the dancers who were in it. */
export function resultsScreen(app: App, result: PerformanceResult, cast: readonly Student[], after: Settled | Rehearsed): Screen {
  const team = profiles(cast);
  const settled = 'venue' in after ? after : null;
  const { name } = activeGroup(app.state);
  return {
    element: h(
      'main',
      { class: 'results' },
      'venue' in after ? competitionHead(result, after, team.length, name) : rehearsalHead(app, result, team.length, name, after),
      h('section', { class: 'panel', 'aria-labelledby': 'moves-title' }, h('h2', { id: 'moves-title' }, 'Who did what'), mistakesTable(result, team), key(anyConfused(result)), confusionNote(result, settled !== null)),
      h('section', { class: 'panel', 'aria-labelledby': 'timing-title' }, h('h2', { id: 'timing-title' }, 'Timing'), timingTable(result, team)),
      settled && h('section', { class: 'panel', 'aria-labelledby': 'xp-title' }, h('h2', { id: 'xp-title' }, 'Experience earned'), xpTable(settled, team)),
      h(
        'div',
        { class: 'actions' },
        !settled && h('button', { class: 'secondary', on: { click: () => app.rehearse() } }, 'Rehearse again'),
        h('button', { class: 'secondary', on: { click: () => app.show(settled ? 'competitions' : 'choreography') } }, settled ? 'Competitions' : 'Change the routine'),
        h('button', { class: 'primary', on: { click: () => app.show('studio') } }, 'Back to the studio'),
      ),
    ),
  };
}

/** How the score is made up: what the average dancer earned, and what the size of the team adds. */
function makeUp({ score, average }: PerformanceResult, size: number): HTMLElement {
  const part = (name: string, value: string) => h('div', {}, h('dt', {}, name), h('dd', {}, value));
  return h('dl', { class: 'make-up' }, part('Average dancer', points(average)), part(`Bonus for ${plural(size, 'dancer')} (×${sizeMultiplier(size)})`, `+${points(score - average)}`), part('Score', points(score)));
}

const anyConfused = (result: PerformanceResult) => result.endingConfused.some(Boolean) || result.moves.some((m) => m.confused.some(Boolean));

function confusionNote(result: PerformanceResult, competed: boolean): HTMLElement | null {
  if (!anyConfused(result)) return null;
  const cost = result.confusionCost ? `Not knowing the dance cost ${plural(result.confusionCost, 'point')}. ` : '';
  return h('p', { class: 'xp-note' }, `${cost}Confused dancers wait to see what the others do, copy them late and make more mistakes.${competed ? ' Rehearse the dance to the end to teach it to them.' : ''}`);
}

/** What the rehearsal taught, and who still has it to learn. */
function lesson(app: App, { finished, away }: Rehearsed): HTMLElement {
  if (!finished) return h('p', { class: 'lesson stopped' }, 'You stopped before the end, so nobody has learned anything new. The same dancers will be there when you try again.');
  const knowledge = groupKnowledge(app.state);
  const behind = dancersIn(app.state).flatMap((s, i) => (knowsAll(knowledge[i]) ? [] : [getProfile(s.id).name]));
  const absent = away.map((id) => getProfile(id).name);
  const still = behind.length ? ` ${listNames(behind)} ${behind.length === 1 ? 'was away and still has' : 'were away and still have'} it to learn.` : absent.length ? ` ${listNames(absent)} ${absent.length === 1 ? 'was' : 'were'} away, but already ${absent.length === 1 ? 'knows' : 'know'} it.` : '';
  return h('p', { class: `lesson${behind.length ? ' behind' : ''}` }, `${knowledge.length === 1 ? getProfile(dancersIn(app.state)[0].id).name : away.length ? 'Everyone who was here' : 'Everyone'} now knows this dance.${still}`);
}

function rehearsalHead(app: App, result: PerformanceResult, size: number, group: string, rehearsed: Rehearsed): HTMLElement {
  return h(
    'header',
    { class: 'results-head' },
    h('div', {}, h('p', { class: 'results-place' }, `Rehearsal: ${group}`), h('h1', {}, `${points(result.score)} points`), makeUp(result, size), h('p', {}, `A clean run would score ${points(result.perfectScore)}. Rehearsals earn no money or experience.`)),
    lesson(app, rehearsed),
  );
}

function competitionHead(result: PerformanceResult, { venue, reward }: Settled, size: number, group: string): HTMLElement {
  const { medal } = reward;
  const next = COMPETITIONS[COMPETITIONS.indexOf(venue) + 1];
  const top = venue.targets.gold * 1.15;
  const at = (n: number) => `${Math.min(100, (n / top) * 100).toFixed(1)}%`;
  const profit = reward.prize - reward.entryFee;
  return h(
    'header',
    { class: `results-head ${medal ?? 'none'}` },
    h('div', { class: `medal ${medal ?? 'none'}`, 'aria-hidden': 'true' }, medal ? MEDAL_NAMES[medal] : 'No medal'),
    h(
      'div',
      {},
      h('p', { class: 'results-place' }, `${venue.name}: ${group}`),
      h('h1', {}, medal ? `${MEDAL_NAMES[medal]} with ${points(result.score)} points` : `${points(result.score)} points, no medal this time`),
      makeUp(result, size),
      h(
        'div',
        { class: 'score-scale', role: 'img', 'aria-label': `Bronze needs ${venue.targets.bronze}, silver ${venue.targets.silver}, gold ${venue.targets.gold}.` },
        h('i', { class: 'fill', style: `width:${at(result.score)}` }),
        (['bronze', 'silver', 'gold'] as const).map((m) => h('span', { class: m, style: `left:${at(venue.targets[m])}` }, `${MEDAL_NAMES[m]} ${points(venue.targets[m])}`)),
      ),
    ),
    h(
      'dl',
      { class: 'takings' },
      h('div', {}, h('dt', {}, medal ? 'Prize' : 'No prize'), h('dd', {}, money(reward.prize))),
      reward.entryFee > 0 && h('div', {}, h('dt', {}, 'Entry fee'), h('dd', {}, money(-reward.entryFee))),
      h('div', { class: 'total' }, h('dt', {}, profit >= 0 ? 'Earned' : 'Spent'), h('dd', {}, money(Math.abs(profit)))),
    ),
    !medal && h('p', { class: 'learned' }, 'Only medals pay, but everyone who danced learned from it. See the experience below.'),
    reward.unlockedNext && next && h('p', { class: 'unlocked' }, `The ${next.name} is now open to you.`),
    !next && medal === 'gold' && h('p', { class: 'unlocked' }, 'You have won the biggest prize in dance. Take a bow!'),
  );
}

function mistakesTable(result: PerformanceResult, team: readonly StudentProfile[]): HTMLElement {
  return h(
    'div',
    { class: 'scroll', tabindex: '0', role: 'group', 'aria-label': 'Results for each move' },
    h(
      'table',
      { class: 'marks' },
      h(
        'thead',
        {},
        h('tr', {}, h('th', { scope: 'col' }, 'Student'), result.moves.map((m) => h('th', { scope: 'col', class: m.type }, getMove(m.moveId).name)), h('th', { scope: 'col', class: 'num' }, 'Points')),
      ),
      h(
        'tbody',
        {},
        team.map((s, i) =>
          h(
            'tr',
            {},
            h('th', { scope: 'row' }, s.name),
            result.moves.map((m) => h('td', {}, mark(m.outcomes[i]), m.confused[i] && lostMark())),
            h('td', { class: 'num' }, points(result.moves.reduce((sum, m) => sum + m.points[i], 0))),
          ),
        ),
      ),
      h('tfoot', {}, h('tr', {}, h('th', { scope: 'row' }, 'Score'), result.moves.map((m) => h('td', {}, m.total)), h('td', { class: 'num' }, points(result.score)))),
    ),
  );
}

const mark = (o: Outcome) => h('span', { class: `mark ${o}`, title: OUTCOME_NAMES[o] }, h('span', { 'aria-hidden': 'true' }, OUTCOME_MARKS[o]), h('span', { class: 'sr-only' }, OUTCOME_NAMES[o]));
const lostMark = () => h('span', { class: 'mark confused', title: CONFUSED_NAME }, h('span', { 'aria-hidden': 'true' }, CONFUSED_MARK), h('span', { class: 'sr-only' }, `, ${CONFUSED_NAME.toLowerCase()}`));
const key = (confused: boolean) => h('p', { class: 'key', 'aria-hidden': 'true' }, OUTCOMES.map((o) => h('span', {}, mark(o), OUTCOME_NAMES[o])), confused && h('span', {}, lostMark(), 'Confused: did not know the move'));

/** Who was early, late or on the beat, drawn as a mark either side of a centre line. */
function timingTable(result: PerformanceResult, team: readonly StudentProfile[]): HTMLElement {
  const timings = [...result.moves.map((m) => m.timing), result.endingTiming];
  const lost = [...result.moves.map((m) => m.confused), result.endingConfused];
  return h(
    'div',
    {},
    h(
      'div',
      { class: 'scroll', tabindex: '0', role: 'group', 'aria-label': 'Timing for each move' },
      h(
        'table',
        { class: 'marks timing-marks' },
        h(
          'thead',
          {},
          h('tr', {}, h('th', { scope: 'col' }, 'Student'), result.moves.map((m) => h('th', { scope: 'col', class: m.type }, getMove(m.moveId).name)), h('th', { scope: 'col', class: 'ending' }, 'Ending'), h('th', { scope: 'col', class: 'num' }, 'On the beat')),
        ),
        h(
          'tbody',
          {},
          team.map((s, i) =>
            h(
              'tr',
              {},
              h('th', { scope: 'row' }, s.name),
              timings.map((timing, at) => {
                const confused = lost[at][i];
                const grade = timingGrade(timing[i]);
                return h(
                  'td',
                  {},
                  h('span', { class: `offbeat ${confused ? 'confused' : grade}`, title: `${Math.abs(timing[i]).toFixed(2)} of a beat ${timing[i] < 0 ? 'early' : 'late'}` }, h('i', { style: `left:${Math.min(100, 50 + timing[i] * 100)}%`, 'aria-hidden': 'true' })),
                  h('span', { class: `grade ${confused ? 'confused' : grade}` }, confused ? CONFUSED_NAME : grade === 'on' ? 'On' : TIMING_NAMES[grade]),
                );
              }),
              h('td', { class: 'num' }, `${timings.filter((t) => timingGrade(t[i]) === 'on').length} of ${timings.length}`),
            ),
          ),
        ),
      ),
    ),
    h('p', { class: 'xp-note' }, result.timingCost ? `Being off the beat cost the team ${plural(result.timingCost, 'point')}. Train timing to tighten them up.` : anyConfused(result) ? 'Nobody who knew the dance lost points to timing.' : 'Right on the beat. No points lost to timing.'),
  );
}

function xpTable({ reward, before }: Settled, team: readonly StudentProfile[]): HTMLElement {
  let raised = 0;
  const danced = dancersIn(before);
  const rows = team.map((s, i) =>
    h(
      'tr',
      {},
      h('th', { scope: 'row' }, s.name),
      SKILLS.map((type) => {
        const was = danced[i].xp[type];
        const from = Math.floor(skillLevel(was));
        const to = Math.floor(skillLevel(was + reward.xp[i][type]));
        raised += to - from;
        return h('td', {}, h('b', {}, `+${reward.xp[i][type]}`), to > from ? h('span', { class: `level-up ${type}` }, `Level ${to}`) : null);
      }),
    ),
  );
  return h(
    'div',
    {},
    h('table', { class: 'xp' }, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Student'), SKILLS.map((t) => h('th', { scope: 'col', class: t }, SKILL_NAMES[t])))), h('tbody', {}, rows)),
    h('p', { class: 'xp-note' }, raised ? `${plural(raised, 'skill level')} gained. Harder moves teach more, and a fall teaches half as much.` : 'No new levels yet. Harder moves teach more, and a fall teaches half as much.'),
  );
}
