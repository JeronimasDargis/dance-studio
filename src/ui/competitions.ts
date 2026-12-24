import { activeGroup, dancersIn, MAIN } from '../core/groups';
import { entryProblem, isUnlocked } from '../core/progression';
import { likelyScore } from '../core/scoring';
import type { Medal } from '../core/types';
import { COMPETITIONS } from '../data/competitions';
import { getMove } from '../data/moves';
import type { App, Screen } from './app';
import { h, money, points, refill } from './dom';
import { groupBar } from './groups';
import { MEDAL_NAMES } from './labels';

const MEDALS: readonly Medal[] = ['bronze', 'silver', 'gold'];

export function competitionsScreen(app: App): Screen {
  const about = h('div', { class: 'section-head' });
  const venues = h('ol', { class: 'venues' });
  const groups = groupBar(app, 'Who competes?', () => draw());

  const draw = () => {
    const { state } = app;
    const { id, name, routine: moves } = activeGroup(state);
    const routine = moves.map(getMove);
    const dancers = dancersIn(state);
    const problem = !dancers.length ? `Nobody is in ${name}.` : !routine.length ? `${name} has no routine yet.` : entryProblem(routine.map((m) => m.type));
    refill(about, [
      problem
        ? h(
            'p',
            { class: 'problem' },
            `${problem} `,
            dancers.length ? h('button', { class: 'link', on: { click: () => app.show('choreography') } }, 'Go to choreography') : h('button', { class: 'link', on: { click: () => groups.edit() } }, 'Choose dancers'),
          )
        : h('p', {}, h('b', {}, name), ' would score about ', h('b', {}, points(likelyScore(routine, dancers))), ` with its current routine. ${id === MAIN ? '' : 'Only its dancers learn from it. '}Win any medal to open the next competition.`),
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
            h('button', { class: 'primary', disabled: blocked, on: { click: () => app.compete(i) } }, c.entryFee ? `Enter for ${money(c.entryFee)}` : 'Enter for free'),
            reason && h('p', {}, reason),
          ),
        );
      }),
    );
  };
  draw();

  return { element: h('main', { class: 'competitions' }, h('h1', {}, 'Competitions'), groups.element, about, venues) };
}
