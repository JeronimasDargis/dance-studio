import { beat as sound } from '../audio';
import type { PerformanceResult } from '../core/scoring';
import { STUDENTS } from '../data/students';
import { getClip, getMove } from '../data/moves';
import { Director, FORMATION, newPlacement } from '../dance/director';
import { BEATS_PER_SECOND } from '../dance/tempo';
import type { Backdrop } from '../stage/scenery';
import type { App, Screen } from './app';
import { announce, h, points } from './dom';
import { OUTCOME_NAMES } from './labels';

export interface Show {
  title: string;
  /** The theatre's lighting, or null for a rehearsal in the studio. */
  backdrop: Backdrop | null;
  result: PerformanceResult;
  onEnd(): void;
}

/** How long a mistake's label stays above a dancer's head. */
const TAG_BEATS = 1.9;

export function performanceScreen(app: App, show: Show): Screen {
  const { result } = show;
  const director = new Director(result.moves.map((m) => ({ clip: getClip(m.moveId), outcomes: m.outcomes })));
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const tags = STUDENTS.map(() => h('span', { class: 'mistake-tag', hidden: true }));
  const score = h('output', { class: 'score-number' }, '0');
  const gain = h('span', { class: 'score-gain', 'aria-hidden': 'true' });
  const current = h('p', { class: 'now-move', 'aria-live': 'polite' }, 'Get ready');
  const count = h('div', { class: 'count', 'aria-hidden': 'true' }, [1, 2, 3, 4].map((n) => h('i', {}, n)));
  const steps = h('ol', { class: 'set-list', 'aria-label': 'Routine' }, result.moves.map((m) => h('li', { class: m.type }, getMove(m.moveId).name)));

  const view = h('div', { class: 'show-view' }, tags);
  const element = h(
    'main',
    { class: `show ${show.backdrop ? 'theatre' : 'rehearsal'}` },
    view,
    h('div', { class: 'show-title' }, h('h1', {}, show.title), show.backdrop ? null : h('p', {}, 'Free practice. Nothing at stake.')),
    h('div', { class: 'score' }, h('span', { class: 'score-label' }, 'Score'), score, gain),
    h(
      'div',
      { class: 'show-foot' },
      h('div', { class: 'now' }, current, count),
      steps,
      h(
        'div',
        { class: 'actions' },
        muteButton(),
        h('button', { class: 'secondary', on: { click: () => finish() } }, show.backdrop ? 'Skip to results' : 'End rehearsal'),
      ),
    ),
  );

  let ended = false;
  const finish = () => {
    if (ended) return;
    ended = true;
    show.onEnd();
  };

  return {
    element,
    start() {
      app.stage.mount(view);
      app.stage.setPlace(show.backdrop ?? 'studio');
      app.stage.setCast(STUDENTS);
      const placement = newPlacement();
      let now = 0;
      let lastBeat = -1;
      let lastMove = -2;
      let scored = 0;
      let total = 0;
      let camera = 0;

      app.animate((seconds) => {
        if (ended) return;
        now += seconds * BEATS_PER_SECOND;
        const whole = Math.floor(now);
        if (whole !== lastBeat) {
          lastBeat = whole;
          sound.tick(whole % 4 === 0);
          [...count.children].forEach((dot, i) => dot.classList.toggle('on', i === whole % 4));
        }

        const move = director.moveAt(now);
        if (move !== lastMove) {
          lastMove = move;
          const bowing = now >= director.bowStart;
          current.textContent = move >= 0 ? getMove(result.moves[move].moveId).name : bowing ? 'Take a bow' : 'Get ready';
          [...steps.children].forEach((li, i) => {
            li.classList.toggle('current', i === move);
            li.classList.toggle('done', bowing || (move >= 0 && i < move));
          });
          steps.children[Math.max(0, move)]?.scrollIntoView({ block: 'nearest', inline: 'center' });
        }

        while (scored < result.moves.length && now >= director.cruxBeat(scored)) {
          const points = result.moves[scored].total;
          total += points;
          score.textContent = total.toLocaleString('en-GB');
          gain.textContent = `+${points}`;
          if (!calm) gain.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none', offset: 0.2 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: 1300, fill: 'forwards' });
          scored++;
        }

        FORMATION.forEach((_, i) => app.stage.place(i, director.place(i, now, placement)));
        const centre = director.centreAt(now) * 0.75;
        // Reduced motion: hold the camera still and stand further back instead.
        camera = calm ? 0 : camera + (centre - camera) * Math.min(1, seconds * 3);
        app.stage.render({ x: camera, y: 1.22, width: calm ? 10.6 : 8.6, height: 4.4, from: 1.75 });

        const judged = scored - 1;
        const showing = judged >= 0 && now - director.cruxBeat(judged) < TAG_BEATS;
        tags.forEach((tag, i) => {
          const outcome = showing ? result.moves[judged].outcomes[i] : 'clean';
          tag.hidden = outcome === 'clean';
          if (outcome === 'clean') return;
          tag.className = `mistake-tag ${outcome}`;
          tag.textContent = `${STUDENTS[i].name}: ${OUTCOME_NAMES[outcome].toLowerCase()}`;
          const { x, y } = app.stage.headOnScreen(i);
          tag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
        });

        if (now >= director.totalBeats - 0.4) {
          announce(`Finished with ${points(result.score)} points.`);
          finish();
        }
      });
    },
  };
}

export function muteButton(): HTMLElement {
  const button = h('button', { class: 'quiet mute', on: { click: () => { sound.toggle(); draw(); } } });
  const draw = () => {
    button.textContent = sound.muted ? 'Unmute beat' : 'Mute beat';
  };
  draw();
  return button;
}

