import { activeGroup, dancersIn } from '../core/groups';
import { profiles, swapPlaces, whoStandsWhere } from '../core/team';
import { formation, reach, rows } from '../dance/formation';
import type { App } from './app';
import { announce, h, refill } from './dom';
import { portrait } from './portrait';

/** Pixels a press can wander before it counts as a drag. */
const SLIP = 6;
/** How near a dragged dancer must be to the middle of another to land on them, in pixels. */
const CATCH = 46;
/** Small teams keep about the same spacing on the plan as big ones, instead of spreading to its edges. */
const LEAST_REACH = 3.2;

const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n] ?? 'th'}`;

/** The stage from above, as the audience sees it, where two dancers can change places. */
export function lineUpPanel(app: App, onSwap: () => void): { element: HTMLElement; draw(focusKey?: string): void } {
  /** The place whose dancer is waiting to be swapped. */
  let picked: number | null = null;
  /** The group on the plan. Turning to another drops whoever was picked. */
  let shown = app.state.active;
  let drag: { from: number; x: number; y: number; over: number | null; moving: boolean } | null = null;
  /** A drag ends with a click on the dancer who was dragged, which must not pick them up again. */
  let ignoreClick = false;

  const floor = h('ul', { class: 'floor', 'aria-label': 'Places on stage' });
  const hint = h('p', { class: 'line-up-hint' });
  const title = h('h2', { id: 'line-up-title' });
  const element = h(
    'section',
    { class: 'line-up', 'aria-labelledby': 'line-up-title', on: { keydown: onKey } },
    title,
    hint,
    h('div', { class: 'plan' }, h('span', { class: 'edge' }, 'Back'), floor, h('span', { class: 'edge audience' }, 'Front, facing the audience')),
  );

  const buttons = () => [...floor.querySelectorAll<HTMLElement>('.place')];
  const dancers = () => {
    const team = profiles(dancersIn(app.state));
    return whoStandsWhere(app.state).map((i) => team[i]);
  };
  const size = () => activeGroup(app.state).lineUp.length;
  const plan = () => rows(formation(size()));
  /** Such as "front row, 2nd of 4 from the left". */
  const describe = (place: number) => {
    const all = plan();
    if (size() === 1) return 'centre stage';
    const row = all.findIndex((r) => r.includes(place));
    const along = `${ordinal(all[row].indexOf(place) + 1)} of ${all[row].length} from the left`;
    if (all.length === 1) return along;
    const between = all.length === 3 ? 'middle' : ordinal(row + 1);
    return `${row === 0 ? 'front' : row === all.length - 1 ? 'back' : between} row, ${along}`;
  };

  function swap(a: number, b: number): void {
    const [one, other] = [dancers()[a].name, dancers()[b].name];
    picked = null;
    app.update(swapPlaces(app.state, a, b));
    announce(`${one} and ${other} swapped. ${one} is now ${describe(b)}. ${other} is now ${describe(a)}.`);
    onSwap();
    draw(`place-${b}`);
  }
  function choose(place: number): void {
    if (ignoreClick || size() < 2) return;
    if (picked !== null && picked !== place) return swap(picked, place);
    picked = picked === place ? null : place;
    announce(picked === null ? 'Nobody picked.' : `${dancers()[place].name} picked. Now choose who to swap with, or press Escape.`);
    draw(`place-${place}`);
  }

  function onKey(e: KeyboardEvent): void {
    if (e.key === 'Escape' && picked !== null) {
      const from = picked;
      picked = null;
      announce('Nobody picked.');
      return draw(`place-${from}`);
    }
    const at = buttons().indexOf(document.activeElement as HTMLElement);
    const [across, back] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key] ?? [0, 0];
    if (at < 0 || (!across && !back)) return;
    e.preventDefault();
    const all = plan();
    const row = all.findIndex((r) => r.includes(at));
    const spots = formation(size());
    const to = back
      ? all[row + back]?.reduce((a, b) => (Math.abs(spots[b].x - spots[at].x) < Math.abs(spots[a].x - spots[at].x) ? b : a))
      : all[row][all[row].indexOf(at) + across];
    if (to !== undefined) buttons()[to].focus();
  }

  // Pointer events rather than the browser's own dragging, which does not work by touch.
  function press(e: PointerEvent, place: number): void {
    ignoreClick = false;
    if (e.button !== 0 || size() < 2) return;
    drag = { from: place, x: e.clientX, y: e.clientY, over: null, moving: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent): void {
    if (!drag) return;
    const [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y];
    if (!drag.moving && Math.hypot(dx, dy) < SLIP) return;
    drag.moving = true;
    const all = buttons();
    all[drag.from].classList.add('dragging');
    all[drag.from].style.translate = `${dx}px ${dy}px`;
    const near = all.map((button, place) => {
      const box = button.getBoundingClientRect();
      return { place, far: Math.hypot(e.clientX - box.x - box.width / 2, e.clientY - box.y - box.height / 2) };
    });
    const best = near.filter((n) => n.place !== drag!.from).reduce((a, b) => (b.far < a.far ? b : a));
    drag.over = best.far < CATCH ? best.place : null;
    all.forEach((button, place) => button.classList.toggle('over', place === drag!.over));
  }
  function release(e: PointerEvent): void {
    if (!drag) return;
    const { from, over, moving } = drag;
    drag = null;
    if (!moving) return;
    ignoreClick = true;
    if (e.type === 'pointerup' && over !== null) swap(from, over);
    else draw();
  }

  function draw(focusKey?: string): void {
    const team = dancers();
    const spots = formation(team.length);
    const all = plan();
    const half = Math.max(LEAST_REACH, reach(spots));
    if (shown !== app.state.active || (picked !== null && picked >= team.length)) picked = null;
    shown = app.state.active;
    title.textContent = `Line-up: ${activeGroup(app.state).name}`;
    hint.textContent =
      team.length < 2
        ? 'With two dancers or more, you can choose who stands where.'
        : picked === null
          ? 'Drag one dancer onto another, or choose one and then the other, to swap them. It changes the look, never the score.'
          : `Now choose who swaps with ${team[picked].name}. Choose ${team[picked].name} again to stop.`;
    floor.style.setProperty('--rows', String(all.length));
    floor.classList.toggle('picking', picked !== null);
    refill(
      floor,
      team.map((profile, place) => {
        const { name } = profile;
        const row = all.findIndex((r) => r.includes(place));
        const x = 0.5 + spots[place].x / half / 2;
        const y = all.length === 1 ? 0.5 : 1 - row / (all.length - 1);
        return h(
          'li',
          { style: `--x:${x.toFixed(3)};--y:${y.toFixed(3)}` },
          h(
            'button',
            {
              class: 'place',
              'data-key': `place-${place}`,
              'aria-pressed': String(picked === place),
              'aria-label': `${name}, ${describe(place)}`,
              on: { click: () => choose(place), pointerdown: (e) => press(e, place), pointermove: move, pointerup: release, pointercancel: release },
            },
            portrait(profile),
            h('span', { class: 'place-name' }, name),
          ),
        );
      }),
      focusKey,
    );
  }
  draw();
  return { element, draw };
}
