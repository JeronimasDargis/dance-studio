/**
 * Development page showing frames from every move side by side.
 * Run `npm run dev` and open /gallery.html. Options:
 *   ?move=pirouette      one move            ?type=leap       one group
 *   ?frames=12           frames per move     ?outcome=fall    show a mistake
 */
import type { Outcome } from '../src/core/types';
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

for (const move of MOVES) {
  if (query.has('move') && query.get('move') !== move.id) continue;
  if (query.has('type') && query.get('type') !== move.type) continue;
  const director = new Director([{ clip: getClip(move.id), outcomes: [outcome] }], [{ x: 0, z: 0 }]);
  const section = document.createElement('section');
  section.innerHTML = `<h2>${move.name} (${move.type}, ${move.difficulty})</h2><div class="strip"></div>`;
  for (let i = 0; i < frames; i++) {
    const from = Number(query.get('from') ?? 0.4);
    const to = Number(query.get('to') ?? move.beats - 0.5 + extra);
    const beat = from + ((to - from) * i) / (frames - 1);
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
