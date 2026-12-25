import { correctRegister, fillRegister, markDancer, unmarked, whoIsHere, wrongMarks, type Mark } from '../core/attendance';
import { activeGroup, dancersIn } from '../core/groups';
import { groupKnowledge, knowsAll } from '../core/knowledge';
import { profiles } from '../core/team';
import { getProfile } from '../data/students';
import { idle, newPlacement } from '../dance/director';
import { formation } from '../dance/formation';
import { AT, smooth } from '../dance/pose';
import { floorHeight } from '../dance/skeleton';
import type { App, Screen } from './app';
import { announce, h, plural, refill } from './dom';
import { listNames, whatIsNew, whoKnows } from './knowing';
import { portrait } from './portrait';
import { FEW, roomDepth, roomShot } from './room';
import { moveThrough } from './roster';

/** Seconds a hand stays up, and seconds of silence before it is clear that nobody is going to answer. */
const HAND_UP = 1.9;
const SILENCE = 0.8;

type Answer = 'here' | 'waiting' | 'silent';

/** The register, taken at the start of every rehearsal. */
export function registerScreen(app: App): Screen {
  const group = activeGroup(app.state);
  const dancers = dancersIn(app.state);
  const knowledge = groupKnowledge(app.state);
  const here = whoIsHere(app.state).map((s) => s.id);
  // They wait together, so nobody can tell who is missing until they call the names.
  const waiting = group.lineUp.filter((id) => here.includes(id));
  const spots = formation(waiting.length);
  const team = waiting.map(getProfile);
  const raised = waiting.map(() => Infinity);
  const answers = new Map<string, Answer>();
  const timers: ReturnType<typeof setTimeout>[] = [];
  /** Marks pointed out as wrong when the player tried to start. */
  let wrong: string[] = [];

  const tags = team.map((s) => h('span', { class: 'name-tag', hidden: true }, s.name));
  const view = h('div', { class: 'register-view' }, h('div', { class: team.length > FEW ? 'names many' : 'names' }, tags));
  const list = h('ul', { class: 'register-list', on: { keydown: keys } });
  const status = h('p', { class: 'register-status', role: 'status' });
  const foot = h('div', { class: 'actions' });
  const names = profiles(dancers).map((p) => p.name);
  const marks = () => app.state.register?.marks ?? {};

  const answer = (id: string) => {
    const at = waiting.indexOf(id);
    if (at >= 0) {
      answers.set(id, 'here');
      raised[at] = 0;
      tags[at].hidden = false;
    } else answers.set(id, 'silent');
  };
  const call = (id: string) => {
    const { name } = getProfile(id);
    if (waiting.includes(id)) {
      answer(id);
      announce(`${name} answers: Here!`);
    } else if (answers.get(id) !== 'waiting') {
      answers.set(id, 'waiting');
      timers.push(
        setTimeout(() => {
          if (answers.get(id) !== 'waiting') return;
          answer(id);
          announce(`${name}: no answer.`);
          draw();
        }, SILENCE * 1000),
      );
    }
    draw(`call-${id}`);
  };
  const mark = (id: string, as: Mark) => {
    app.update(markDancer(app.state, id, as));
    wrong = wrong.filter((other) => other !== id);
    if (!wrong.length) status.textContent = '';
    announce(`${getProfile(id).name} marked ${as}.`);
    const left = unmarked(app.state);
    const from = dancers.findIndex((s) => s.id === id);
    const next = dancers.slice(from + 1).find((s) => left.includes(s.id))?.id ?? left[0];
    draw(next ? `call-${next}` : 'start');
    list.querySelector('.next')?.scrollIntoView({ block: 'nearest' });
  };
  const fill = () => {
    for (const id of unmarked(app.state)) answer(id);
    app.update(fillRegister(app.state));
    const { away } = app.state.register!;
    announce(away.length ? `Register filled in. ${listNames(away.map((id) => getProfile(id).name))} away.` : 'Register filled in. Everyone is here.');
    draw('start');
  };
  const start = () => {
    const left = unmarked(app.state).length;
    if (left) return announce(`${plural(left, 'dancer')} still to mark.`);
    wrong = wrongMarks(app.state);
    if (!wrong.length) return app.startRehearsal();
    status.textContent = wrong.map((id) => `${getProfile(id).name} is ${here.includes(id) ? 'here, but marked away' : 'not here, but marked here'}.`).join(' ') + ' Change the mark before you start.';
    draw('correct');
    list.querySelector('.wrong')?.scrollIntoView({ block: 'nearest' });
  };
  const correct = () => {
    app.update(correctRegister(app.state));
    wrong = [];
    status.textContent = '';
    announce('The register is right now.');
    draw('start');
  };

  /** H and A mark whoever has the focus. Up and Down move from one dancer to the next. */
  function keys(e: KeyboardEvent): void {
    const from = e.target as HTMLElement;
    const { dancer, column } = from.dataset;
    if (!dancer || !column || e.ctrlKey || e.metaKey || e.altKey) return;
    if (moveThrough(e, [...list.querySelectorAll<HTMLElement>(`[data-column=${column}]`)])) return;
    const as = ({ h: 'here', a: 'away' } as const)[e.key.toLowerCase() as 'h' | 'a'];
    if (!as) return;
    e.preventDefault();
    mark(dancer, as);
  }

  const ANSWERS: Record<Answer, string> = { here: '“Here!”', waiting: '…', silent: 'No answer' };
  function row(id: string, i: number, next: string | undefined): HTMLElement {
    const profile = getProfile(id);
    const { name } = profile;
    const marked = marks()[id];
    const said = answers.get(id);
    const record = app.state.attendance[id];
    const button = (column: string, label: string, spoken: string, onClick: () => void, pressed?: boolean) =>
      h('button', { class: `mark-${column}`, 'data-key': `${column}-${id}`, 'data-column': column, 'data-dancer': id, 'aria-label': spoken, 'aria-pressed': pressed === undefined ? undefined : String(pressed), on: { click: onClick } }, label);
    return h(
      'li',
      { class: `${id === next ? 'next' : ''}${wrong.includes(id) ? ' wrong' : ''}` },
      portrait(profile),
      h(
        'div',
        { class: 'register-name' },
        h('b', {}, name),
        said && h('span', { class: `answer ${said}` }, ANSWERS[said]),
        h('span', { class: `register-note${knowsAll(knowledge[i]) ? '' : ' new'}` }, whatIsNew(knowledge[i]), record && h('span', { class: 'record' }, `, came to ${record.attended} of ${record.attended + record.missed}`)),
      ),
      button('call', 'Call', `Call ${name}`, () => call(id)),
      button('here', 'Here', `Mark ${name} here`, () => mark(id, 'here'), marked === 'here'),
      button('away', 'Away', `Mark ${name} away`, () => mark(id, 'away'), marked === 'away'),
    );
  }

  const draw = (focusKey?: string) => {
    const left = unmarked(app.state);
    refill(list, dancers.map((s, i) => row(s.id, i, left[0])), focusKey);
    refill(
      foot,
      [
        left.length
          ? h('button', { class: 'secondary', 'data-key': 'fill', on: { click: fill } }, left.length === dancers.length ? 'Fill it in for me' : 'Fill in the rest')
          : wrong.length > 0 && h('button', { class: 'secondary', 'data-key': 'correct', on: { click: correct } }, 'Put it right'),
        h('button', { class: 'primary', 'data-key': 'start', 'aria-disabled': left.length ? 'true' : undefined, on: { click: start } }, left.length ? `${left.length} still to mark` : 'Start the rehearsal'),
      ],
      focusKey,
    );
  };
  draw();

  return {
    element: h(
      'main',
      { class: 'register' },
      view,
      h(
        'section',
        { class: 'register-panel', 'aria-labelledby': 'register-title' },
        h('div', { class: 'register-head' }, h('h1', { id: 'register-title' }, `Register: ${group.name}`), h('button', { class: 'quiet', on: { click: () => app.show('choreography') } }, 'Not now')),
        h('p', {}, h('b', {}, whoKnows(names, knowledge)), ' Whoever is here and dances to the end will know it.'),
        h('p', { class: 'keys-help' }, 'Call each name, then mark them. ', h('span', { class: 'hint' }, 'Keys: Enter calls, H for here, A for away.')),
        list,
        h('div', { class: 'register-foot' }, status, foot),
      ),
    ),
    start() {
      app.stage.mount(view);
      app.stage.setPlace('studio');
      app.stage.setCast(team);
      app.stage.setRoom(0, roomDepth(team.length));
      const placement = newPlacement();
      let time = 0;
      app.animate((seconds) => {
        time += seconds;
        spots.forEach((spot, i) => {
          idle(placement.pose, time, i);
          raised[i] += seconds;
          const up = smooth(raised[i] / 0.25) * (1 - smooth((raised[i] - HAND_UP + 0.4) / 0.4));
          if (up > 0) {
            // One arm straight up with a small wave, looking at whoever called.
            [172, 14, 0, 12 + 12 * Math.sin(raised[i] * 11)].forEach((angle, k) => (placement.pose[AT.armR + k] += (angle - placement.pose[AT.armR + k]) * up));
            placement.pose[AT.head] += (-8 - placement.pose[AT.head]) * up;
            placement.pose[AT.head + 1] *= 1 - up;
          }
          Object.assign(placement, spot, { yaw: spot.x * -5, y: floorHeight(placement.pose) });
          app.stage.place(i, placement);
        });
        app.stage.render(roomShot(spots));
        // When the register is filled in they all answer at once, and there is only room for names.
        const chorus = raised.filter((r) => r < HAND_UP).length > 6;
        tags.forEach((tag, i) => {
          if (tag.hidden) return;
          tag.textContent = raised[i] < HAND_UP && !chorus ? `${team[i].name}: “Here!”` : team[i].name;
          tag.classList.toggle('speaking', raised[i] < HAND_UP);
          const { x, y } = app.stage.headOnScreen(i);
          tag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
        });
      });
    },
    stop() {
      timers.forEach(clearTimeout);
    },
  };
}
