import { skillLevel, type CompetitionReward, type GameState } from '../core/progression';
import { sizeMultiplier, type PerformanceResult } from '../core/scoring';
import { activeGroup, allGroups, dancersIn } from '../core/groups';
import { knowledgeOf, knowsAll } from '../core/knowledge';
import { struggles, type OpenNotes, type PastNote } from '../core/notes';
import { profiles } from '../core/team';
import { timingGrade } from '../core/timing';
import { OUTCOMES, SKILLS, type Outcome, type Skill, type Student } from '../core/types';
import { getProfile, type StudentProfile } from '../data/students';
import { COMPETITIONS, type Venue } from '../data/competitions';
import { getMove } from '../data/moves';
import type { App, Screen } from './app';
import { h, money, plural, points } from './dom';
import { listNames } from './knowing';
import { CONFUSED_MARK, CONFUSED_NAME, MEDAL_NAMES, OUTCOME_MARKS, OUTCOME_NAMES, SKILL_NAMES, TIMING_NAMES } from './labels';
import { outcomeTags, VERDICT_NAMES } from './pastNotes';
import { portrait } from './portrait';

export interface Settled {
  venue: Venue;
  reward: CompetitionReward;
  /** The team as they were before the experience was added. */
  before: GameState;
}

export interface Rehearsed {
  /** The notes as they were when the player finished them. */
  notes: OpenNotes;
  /** What each dancer was told, and what came of it. */
  given: Record<string, PastNote>;
}

/** Results of a competition. They do not say who slipped on what: that is for the player to see. */
export function resultsScreen(app: App, result: PerformanceResult, cast: readonly Student[], settled: Settled): Screen {
  const team = profiles(cast);
  return {
    element: h(
      'main',
      { class: 'results' },
      competitionHead(result, settled, team.length, activeGroup(app.state).name),
      h('section', { class: 'panel', 'aria-labelledby': 'xp-title' }, h('h2', { id: 'xp-title' }, 'Experience earned'), xpTable(settled, team)),
      h(
        'div',
        { class: 'actions' },
        h('button', { class: 'secondary', on: { click: () => app.show('competitions') } }, 'Competitions'),
        h('button', { class: 'primary', on: { click: () => app.show('studio') } }, 'Back to the studio'),
      ),
    ),
  };
}

const afterRehearsal = (app: App) =>
  h(
    'div',
    { class: 'actions' },
    h('button', { class: 'secondary', on: { click: () => app.rehearse() } }, 'Rehearse again'),
    h('button', { class: 'secondary', on: { click: () => app.show('choreography') } }, 'Change the routine'),
    h('button', { class: 'primary', on: { click: () => app.show('studio') } }, 'Back to the studio'),
  );

/** A rehearsal stopped before the end. Nobody learned anything, so there is nothing to tell. */
export function stoppedScreen(app: App): Screen {
  return {
    element: h(
      'main',
      { class: 'results' },
      h('header', { class: 'results-head' }, h('div', {}, h('p', { class: 'results-place' }, `Rehearsal: ${activeGroup(app.state).name}`), h('h1', {}, 'Rehearsal stopped')), h('p', { class: 'lesson stopped' }, 'You stopped before the end, so nobody has learned anything new and there are no notes to write. The same dancers will be there when you try again.')),
      afterRehearsal(app),
    ),
  };
}

/** Once the notes are finished: what came of them, and at last who did what. */
export function reviewScreen(app: App, result: PerformanceResult, after: Rehearsed): Screen {
  const team = profiles(after.notes.cast);
  return {
    element: h(
      'main',
      { class: 'results' },
      rehearsalHead(app, result, team.length, after.notes),
      h('section', { class: 'panel', 'aria-labelledby': 'notes-title' }, h('h2', { id: 'notes-title' }, 'What came of your notes'), notesOutcome(after.given, team)),
      h('section', { class: 'panel', 'aria-labelledby': 'moves-title' }, h('h2', { id: 'moves-title' }, 'Who did what'), mistakesTable(result, team), key(anyConfused(result), anyMissed(result)), confusionNote(result)),
      h('section', { class: 'panel', 'aria-labelledby': 'timing-title' }, h('h2', { id: 'timing-title' }, 'Timing'), nobodyKnew(result) ? h('p', { class: 'xp-note' }, 'Everyone was still learning this dance, so nobody could keep time. Rehearse it again to see how they do.') : timingTable(result, team)),
      afterRehearsal(app),
    ),
  };
}

/** Whether the whole dance was new to all of them, which leaves nothing to say about their timing. */
const nobodyKnew = (result: PerformanceResult) => result.endingConfused.every((c, i) => c || result.endingMissed[i]) && result.moves.every((m) => m.confused.every((c, i) => c || m.missed[i]));

function notesOutcome(given: Record<string, PastNote>, team: readonly StudentProfile[]): HTMLElement {
  const told = team.filter((s) => given[s.id]);
  if (!told.length) return h('p', { class: 'xp-note' }, 'You wrote no notes this time. Everyone can still have one after another rehearsal.');
  const all = told.flatMap((s) => given[s.id].improvements);
  const raised = all.filter((i) => i.result === 'level').length;
  const spoiled = told.filter((s) => given[s.id].improvements.some((i) => i.result === 'wrong')).length;
  return h(
    'div',
    {},
    h(
      'ul',
      { class: 'came-of-notes' },
      told.map((s) => {
        const note = given[s.id];
        return h('li', {}, portrait(s), h('div', {}, h('p', {}, h('b', {}, s.name), note.verdict && h('span', { class: `verdict ${note.verdict}` }, VERDICT_NAMES[note.verdict])), note.text && h('p', { class: 'note-text' }, note.text), note.improvements.length > 0 && h('p', { class: 'came-of-list' }, outcomeTags(note))));
      }),
    ),
    all.length > 0 && h('p', { class: 'xp-note' }, `${raised ? `${plural(raised, 'level')} gained. ` : 'No levels gained this time. '}${spoiled ? `${plural(spoiled, 'note')} spoiled by asking for something the dancer did not get wrong. ` : ''}When everything in a note is right, each improvement works about four times in five. It has to be a real struggle: a stumble, a fall, or two smaller slips. One small slip does no harm, but changes nothing. Their next note can come after their next competition.`),
  );
}

/** How the score is made up: what the average dancer earned, and what the size of the team adds. */
function makeUp({ score, average }: PerformanceResult, size: number): HTMLElement {
  const part = (name: string, value: string) => h('div', {}, h('dt', {}, name), h('dd', {}, value));
  return h('dl', { class: 'make-up' }, part('Average dancer', points(average)), part(`Bonus for ${plural(size, 'dancer')} (×${sizeMultiplier(size)})`, `+${points(score - average)}`), part('Score', points(score)));
}

const anyMissed = (result: PerformanceResult) => result.moves.some((m) => m.missed.some(Boolean));
const anyConfused = (result: PerformanceResult) => result.endingConfused.some(Boolean) || result.moves.some((m) => m.confused.some(Boolean));

function confusionNote(result: PerformanceResult): HTMLElement | null {
  if (!anyConfused(result)) return null;
  const cost = result.confusionCost ? `Not knowing the dance cost ${plural(result.confusionCost, 'point')}. ` : '';
  return h('p', { class: 'xp-note' }, `${cost}Confused dancers wait to see what the others do, copy them late and make more mistakes. A mistake with a dotted edge came only from that, so it is nothing to do with their skill.`);
}

/** What the rehearsal taught, and who still has it to learn. */
function lesson(app: App, { group, moves, ending, away, missed }: OpenNotes): HTMLElement | null {
  const now = allGroups(app.state).find((g) => g.id === group);
  if (!now) return null;
  const dancers = dancersIn(app.state, now);
  const knowledge = knowledgeOf(app.state, { moves, ending }, dancers);
  const behind = dancers.flatMap((s, i) => (knowsAll(knowledge[i]) ? [] : [getProfile(s.id).name]));
  const absent = away.map((id) => getProfile(id).name);
  const still = behind.length ? ` ${listNames(behind)} still ${behind.length === 1 ? 'has' : 'have'} it to learn.` : absent.length ? ` ${listNames(absent)} ${absent.length === 1 ? 'was' : 'were'} away, but already ${absent.length === 1 ? 'knows' : 'know'} it.` : '';
  const { length } = Object.keys(missed);
  const who = behind.length === dancers.length ? 'Nobody danced all of it this time.' : `${knowledge.length === 1 ? getProfile(dancers[0].id).name : length ? 'Everyone who danced all of it' : away.length ? 'Everyone who was here' : 'Everyone'} now knows this dance.`;
  return h('p', { class: `lesson${behind.length ? ' behind' : ''}` }, `${who}${still}`);
}

function rehearsalHead(app: App, result: PerformanceResult, size: number, notes: OpenNotes): HTMLElement {
  return h(
    'header',
    { class: 'results-head' },
    h('div', {}, h('p', { class: 'results-place' }, `Rehearsal: ${notes.groupName}`), h('h1', {}, `${points(result.score)} points`), makeUp(result, size), h('p', {}, `A clean run would score ${points(result.perfectScore)}. Rehearsals earn no money or experience.`)),
    lesson(app, notes),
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
        h('tr', {}, h('th', { scope: 'col' }, 'Student'), result.moves.map((m) => h('th', { scope: 'col', class: m.type }, getMove(m.moveId).name)), h('th', { scope: 'col', class: 'num' }, 'Points'), h('th', { scope: 'col' }, 'Struggled with')),
      ),
      h(
        'tbody',
        {},
        team.map((s, i) =>
          h(
            'tr',
            {},
            h('th', { scope: 'row' }, s.name),
            result.moves.map((m) => m.missed[i] ? h('td', {}, missedMark()) : h('td', {}, mark(m.outcomes[i], m.outcomes[i] !== 'clean' && m.own[i] === 'clean'), m.confused[i] && lostMark())),
            h('td', { class: 'num' }, points(result.moves.reduce((sum, m) => sum + m.points[i], 0))),
            h('td', { class: 'struggled' }, struggles(result, i).map((skill) => h('span', { class: `came-of ${skill}` }, SKILL_NAMES[skill]))),
          ),
        ),
      ),
      h('tfoot', {}, h('tr', {}, h('th', { scope: 'row' }, 'Score'), result.moves.map((m) => h('td', {}, m.total)), h('td', { class: 'num' }, points(result.score)), h('td', {}))),
    ),
  );
}

/** `lost` is a mistake they only made because they did not know the move. */
const mark = (o: Outcome, lost = false) => h('span', { class: `mark ${o}${lost ? ' only-lost' : ''}`, title: OUTCOME_NAMES[o] }, h('span', { 'aria-hidden': 'true' }, OUTCOME_MARKS[o]), h('span', { class: 'sr-only' }, OUTCOME_NAMES[o]));
const lostMark = () => h('span', { class: 'mark confused', title: CONFUSED_NAME }, h('span', { 'aria-hidden': 'true' }, CONFUSED_MARK), h('span', { class: 'sr-only' }, `, ${CONFUSED_NAME.toLowerCase()}`));
const missedMark = () => h('span', { class: 'mark missed', title: 'Not dancing' }, h('span', { 'aria-hidden': 'true' }, '–'), h('span', { class: 'sr-only' }, 'Not dancing'));
const key = (confused: boolean, missed: boolean) => h('p', { class: 'key', 'aria-hidden': 'true' }, OUTCOMES.map((o) => h('span', {}, mark(o), OUTCOME_NAMES[o])), missed && h('span', {}, missedMark(), 'Not dancing: messing about, distracted or sent out'), confused && h('span', {}, lostMark(), 'Confused: did not know the move'));

/** Who was early, late or on the beat, drawn as a mark either side of a centre line. */
function timingTable(result: PerformanceResult, team: readonly StudentProfile[]): HTMLElement {
  const timings = [...result.moves.map((m) => m.timing), result.endingTiming];
  const lost = [...result.moves.map((m) => m.confused), result.endingConfused];
  const absent = [...result.moves.map((m) => m.missed), result.endingMissed];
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
                if (absent[at][i]) return h('td', {}, missedMark());
                const confused = lost[at][i];
                const grade = timingGrade(timing[i]);
                return h(
                  'td',
                  {},
                  h('span', { class: `offbeat ${confused ? 'confused' : grade}`, title: `${Math.abs(timing[i]).toFixed(2)} of a beat ${timing[i] < 0 ? 'early' : 'late'}` }, h('i', { style: `left:${Math.min(100, 50 + timing[i] * 100)}%`, 'aria-hidden': 'true' })),
                  h('span', { class: `grade ${confused ? 'confused' : grade}` }, confused ? CONFUSED_NAME : grade === 'on' ? 'On' : TIMING_NAMES[grade]),
                );
              }),
              h('td', { class: 'num' }, `${timings.filter((t, at) => !absent[at][i] && timingGrade(t[i]) === 'on').length} of ${absent.filter((a) => !a[i]).length}`),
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
  // Falls teach less, so what each dancer earned would give theirs away. This is the average instead.
  const typical = (type: Skill) => Math.round(reward.xp.reduce((sum, xp) => sum + xp[type], 0) / reward.xp.length);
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
        return h('td', {}, `Level ${to}`, to > from ? h('span', { class: `level-up ${type}` }, `Up from ${from}`) : null);
      }),
    ),
  );
  return h(
    'div',
    {},
    h('table', { class: 'xp' }, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Student'), SKILLS.map((t) => h('th', { scope: 'col', class: t }, SKILL_NAMES[t], h('span', { class: 'earned' }, `about +${typical(t)} each`))))), h('tbody', {}, rows)),
    h('p', { class: 'xp-note' }, raised ? `${plural(raised, 'skill level')} gained. Harder moves teach more, and a fall teaches half as much.` : 'No new levels yet. Harder moves teach more, and a fall teaches half as much.'),
  );
}
