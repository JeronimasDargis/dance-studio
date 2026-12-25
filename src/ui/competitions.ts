import { activeGroup, dancersIn, MAIN } from '../core/groups';
import { groupKnowledge, knowsAll } from '../core/knowledge';
import { entryProblem, isUnlocked } from '../core/progression';
import { likelyScore } from '../core/scoring';
import type { Medal } from '../core/types';
import { profiles } from '../core/team';
import { COMPETITIONS } from '../data/competitions';
import { getMove } from '../data/moves';
import type { App, Screen } from './app';
import { h, money, points, refill } from './dom';
import { groupBar } from './groups';
import { whatIsNew, whoKnows } from './knowing';
import { MEDAL_NAMES } from './labels';

const MEDALS: readonly Medal[] = ['bronze', 'silver', 'gold'];

export function competitionsScreen(app: App): Screen {
  const about = h('div', { class: 'section-head' });
  const venues = h('ol', { class: 'venues' });
  const groups = groupBar(app, 'Who competes?', () => draw());

  /** Asks before anyone goes on stage with a dance they do not know. */
  const warning = h('dialog', { class: 'saved warning', 'aria-labelledby': 'warning-title' });
  const enter = (index: number) => {
    const { state } = app;
    if (state.openNotes) return app.compete(index);
    const group = activeGroup(state);
    const team = profiles(dancersIn(state));
    const knowledge = groupKnowledge(state);
    if (knowledge.every(knowsAll)) return app.compete(index);
    const routine = group.routine.map(getMove);
    const lost = knowledge.flatMap((k, i) => (knowsAll(k) ? [] : [{ name: team[i].name, what: whatIsNew(k) }]));
    refill(warning, [
      h('h2', { id: 'warning-title' }, whoKnows(team.map((s) => s.name), knowledge)),
      h('p', {}, 'They will be confused on stage: late, copying the others and making more mistakes. Competing does not teach the dance. A rehearsal does, and it is free.'),
      h('ul', { class: lost.length > 4 ? 'lost-list many' : 'lost-list' }, lost.map(({ name, what }) => h('li', {}, h('b', {}, name), h('span', {}, what)))),
      h(
        'dl',
        { class: 'forecast' },
        h('div', {}, h('dt', {}, 'Likely score now'), h('dd', {}, points(likelyScore(routine, dancersIn(state), knowledge)))),
        h('div', {}, h('dt', {}, 'Once everyone knows it'), h('dd', {}, points(likelyScore(routine, dancersIn(state))))),
        h('div', {}, h('dt', {}, 'Bronze needs'), h('dd', {}, points(COMPETITIONS[index].targets.bronze))),
      ),
      h(
        'div',
        { class: 'actions' },
        h('button', { class: 'quiet', type: 'button', on: { click: () => warning.close() } }, 'Cancel'),
        h('button', { class: 'secondary', type: 'button', on: { click: () => app.compete(index) } }, 'Compete anyway'),
        h('button', { class: 'primary', type: 'button', 'data-key': 'rehearse-first', on: { click: () => app.rehearse() } }, 'Rehearse first'),
      ),
    ]);
    warning.showModal();
    // The safe answer has the focus, so a stray Enter costs nothing.
    warning.querySelector<HTMLElement>('[data-key=rehearse-first]')?.focus();
  };

  const draw = () => {
    const { state } = app;
    const { id, name, routine: moves } = activeGroup(state);
    const routine = moves.map(getMove);
    const dancers = dancersIn(state);
    const problem = !dancers.length ? `Nobody is in ${name}.` : !routine.length ? `${name} has no routine yet.` : entryProblem(routine.map((m) => m.type));
    const knowledge = groupKnowledge(state);
    const ready = knowledge.every(knowsAll);
    refill(about, [
      problem
        ? h(
            'p',
            { class: 'problem' },
            `${problem} `,
            dancers.length ? h('button', { class: 'link', on: { click: () => app.show('choreography') } }, 'Go to choreography') : h('button', { class: 'link', on: { click: () => groups.edit() } }, 'Choose dancers'),
          )
        : h('p', {}, h('b', {}, name), ' would score about ', h('b', {}, points(likelyScore(routine, dancers, knowledge))), ready ? ' with its current routine. ' : ' today. ', !ready && [h('b', { class: 'not-ready' }, whoKnows(profiles(dancers).map((s) => s.name), knowledge)), ` Once everyone does, about ${points(likelyScore(routine, dancers))}. `, h('button', { class: 'link', on: { click: () => app.rehearse() } }, 'Rehearse it'), '. '], `${id === MAIN ? '' : 'Only its dancers learn from it. '}Win any medal to open the next competition.`),
    ]);
    refill(
      venues,
      COMPETITIONS.map((c, i) => {
        const open = isUnlocked(state, COMPETITIONS, i);
        const best = state.medals[c.id];
        const poor = state.money < c.entryFee;
        const blocked = !open || poor || problem !== null;
        const reason = !open ? `Win a medal at the ${COMPETITIONS[i - 1].name} first` : poor ? `You need ${money(c.entryFee - state.money)} more for the fee` : null;
        return h(
          'li',
          { class: `venue${open ? '' : ' locked'}`, style: `--sky:${c.backdrop[0]};--glow:${c.backdrop[1]}` },
          h('div', { class: 'venue-name' }, h('h2', {}, c.name), h('p', {}, c.blurb), best && h('p', { class: `best ${best}` }, `Best so far: ${MEDAL_NAMES[best]}`)),
          h(
            'table',
            { class: 'targets' },
            h('caption', { class: 'sr-only' }, `Scores and prizes at the ${c.name}`),
            h('thead', {}, h('tr', {}, h('td', {}), MEDALS.map((m) => h('th', { scope: 'col' }, h('i', { class: `medal-dot ${m}` }), MEDAL_NAMES[m])))),
            h(
              'tbody',
              {},
              h('tr', {}, h('th', { scope: 'row' }, 'Score'), MEDALS.map((m) => h('td', {}, points(c.targets[m])))),
              h('tr', {}, h('th', { scope: 'row' }, 'Prize'), MEDALS.map((m) => h('td', {}, money(c.prizes[m])))),
            ),
          ),
          h(
            'div',
            { class: 'venue-enter' },
            !blocked && h('p', { class: 'entering' }, name),
            h('button', { class: 'primary', disabled: blocked, on: { click: () => enter(i) } }, c.entryFee ? `Enter for ${money(c.entryFee)}` : 'Enter for free'),
            reason && h('p', {}, reason),
          ),
        );
      }),
    );
  };
  draw();

  return { element: h('main', { class: 'competitions' }, h('h1', {}, 'Competitions'), groups.element, about, venues, warning) };
}
