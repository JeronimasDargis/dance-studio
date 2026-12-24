/**
 * Development page showing frames from every move and ending side by side.
 * Run `npm run dev` and open /gallery.html. Options:
 *   ?move=pirouette      one move            ?type=leap       one group (or type=ending)
 *   ?frames=12           frames per move     ?outcome=fall    show a mistake
 *   ?seed=3              vary how it goes wrong, or outcome=all to compare every kind
 */
import { OUTCOMES, type Outcome } from '../src/core/types';
import { ENDINGS, getEndingClip } from '../src/data/endings';
import { getClip, MOVES } from '../src/data/moves';
import { STUDENTS } from '../src/data/students';
import { COUNT_IN, Director, newPlacement } from '../src/dance/director';
import { Stage } from '../src/stage/stage';

const query = new URLSearchParams(location.search);
const frames = Number(query.get('frames') ?? 10);
const size = Number(query.get('size') ?? 170);
const outcome = (query.get('outcome') ?? 'clean') as Outcome;
const extra = outcome === 'clean' ? 0 : 1.6;

const box = document.createElement('div');
box.style.cssText = `position:absolute;left:-9999px;width:${size}px;height:${size * 1.1}px`;
document.body.append(box);
const stage = new Stage();
stage.mount(box);
stage.setCast([STUDENTS[Number(query.get('dancer') ?? 2)]]);
const placement = newPlacement();

const wanted = (id: string, type: string) => (query.get('move') ?? id) === id && (query.get('type') ?? type) === type;
const spot = [{ x: 0, z: 0 }];

for (const move of MOVES) {
  if (!wanted(move.id, move.type)) continue;
  for (const o of query.get('outcome') === 'all' ? OUTCOMES : [outcome]) {
    strip(`${move.name} (${move.type}, ${move.difficulty}, ${o})`, new Director([{ clip: getClip(move.id), outcomes: [o] }], spot, undefined, Number(query.get('seed') ?? 1)), move.beats - 0.5 + extra);
  }
}
for (const ending of ENDINGS) {
  if (wanted(ending.id, 'ending')) strip(`${ending.name} (ending)`, new Director([], spot, { clip: getEndingClip(ending.id) }), 5);
}

function strip(title: string, director: Director, until: number): void {
  const section = document.createElement('section');
  section.innerHTML = `<h2>${title}</h2><div class="strip"></div>`;
  for (let i = 0; i < frames; i++) {
    const from = Number(query.get('from') ?? 0.4);
    const to = Number(query.get('to') ?? until);
    const beat = from + ((to - from) * i) / Math.max(1, frames - 1);
    director.place(0, COUNT_IN + beat, placement);
    stage.place(0, placement);
    stage.render({ x: placement.x, y: 1.05, width: 2.5, height: 2.75, from: 1.5 });
    const cell = document.createElement('div');
    cell.innerHTML = `<small>${beat.toFixed(2)}</small>`;
    const copy = document.createElement('canvas');
    copy.width = stage.canvas.width;
    copy.height = stage.canvas.height;
    copy.style.width = `${size}px`;
    copy.getContext('2d')!.drawImage(stage.canvas, 0, 0);
    cell.append(copy);
    section.querySelector('.strip')!.append(cell);
  }
  document.body.append(section);
}
document.body.dataset.ready = 'true';
