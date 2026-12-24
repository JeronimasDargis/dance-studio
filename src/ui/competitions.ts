import { entryProblem, isUnlocked } from '../core/progression';
import { likelyScore } from '../core/scoring';
import type { Medal } from '../core/types';
import { COMPETITIONS } from '../data/competitions';
import { getMove } from '../data/moves';
import type { App, Screen } from './app';
import { h, money, points } from './dom';
import { MEDAL_NAMES } from './labels';

const MEDALS: readonly Medal[] = ['bronze', 'silver', 'gold'];

export function competitionsScreen(app: App): Screen {
  const { state } = app;
  const routine = state.routine.map(getMove);
  const problem = routine.length ? entryProblem(routine.map((m) => m.type)) : 'You have no routine yet.';
  const likely = likelyScore(routine, state.students);

  return {
    element: h(
      'main',
      { class: 'competitions' },
      h(
        'div',
        { class: 'section-head' },
        h('h1', {}, 'Competitions'),
        problem
          ? h('p', { class: 'problem' }, `${problem} `, h('button', { class: 'link', on: { click: () => app.show('choreography') } }, 'Go to choreography'))
          : h('p', {}, 'Your team would score about ', h('b', {}, points(likely)), ' with the current routine. Win any medal to open the next competition.'),
      ),
      h(
        'ol',
        { class: 'venues' },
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
              h('button', { class: 'primary', disabled: blocked, on: { click: () => app.compete(i) } }, c.entryFee ? `Enter for ${money(c.entryFee)}` : 'Enter for free'),
              reason && h('p', {}, reason),
            ),
          );
        }),
      ),
    ),
  };
}
