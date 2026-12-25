/**
 * Development page showing frames from every move and ending side by side.
 * Run `npm run dev` and open /gallery.html. Options:
 *   ?move=pirouette      one move            ?type=leap       one group (or type=ending)
 *   ?frames=12           frames per move     ?outcome=fall    show a mistake
 *   ?seed=3              vary how it goes wrong, or outcome=all to compare every kind
 *   ?dancer=7            who dances it: 0 to 3 are the first four, then everyone who might join, in order
 *   ?confused=1          dance it without knowing it. Add team=3 to see them copy the others
 *   ?does=chat           mess about instead of dancing: chat, faces, poke, show-off, giggle or leave. Add team=3 to see who to
 */
import { OUTCOMES, type Outcome } from '../src/core/types';
import { ENDINGS, getEndingClip } from '../src/data/endings';
import { getClip, MOVES } from '../src/data/moves';
import { recruit, STUDENTS } from '../src/data/students';
import { COUNT_IN, Director, newPlacement } from '../src/dance/director';
import { Antics, type Act } from '../src/dance/mischief';
import { formation } from '../src/dance/formation';
import { Stage } from '../src/stage/stage';

const query = new URLSearchParams(location.search);
const frames = Number(query.get('frames') ?? 10);
const size = Number(query.get('size') ?? 170);
const outcome = (query.get('outcome') ?? 'clean') as Outcome;
const confused = query.has('confused');
const extra = outcome === 'clean' && !confused ? 0 : 1.6;
/** How many dance it together. The one in the middle is the one who is confused. */
const team = Number(query.get('team') ?? 1);
const lost = Array.from({ length: team }, (_, i) => confused && i === Math.floor(team / 2));
const timing = lost.map((l) => (l ? 0.9 : 0));

const box = document.createElement('div');
box.style.cssText = `position:absolute;left:-9999px;width:${size}px;height:${size * 1.1}px`;
document.body.append(box);
const stage = new Stage();
stage.mount(box);
stage.setCast(lost.map((_, i) => Number(query.get('dancer') ?? 2) + i).map((n) => STUDENTS[n] ?? recruit(n - STUDENTS.length)));
const placement = newPlacement();
const middle = Math.floor(team / 2);
const does = query.get('does') as Act['does'] | null;
const act: Act | null = does && { does, from: COUNT_IN, to: 99, at: team > 1 ? middle - 1 : null };

const wanted = (id: string, type: string) => (query.get('move') ?? id) === id && (query.get('type') ?? type) === type;
const spot = team > 1 ? formation(team) : [{ x: 0, z: 0 }];

for (const move of MOVES) {
  if (!wanted(move.id, move.type)) continue;
  for (const o of query.get('outcome') === 'all' ? OUTCOMES : [outcome]) {
    strip(`${move.name} (${move.type}, ${move.difficulty}, ${o})`, new Director([{ clip: getClip(move.id), outcomes: lost.map((l, i) => (l || i === 0 && !confused ? o : 'clean')), timing, confused: lost }], spot, undefined, Number(query.get('seed') ?? 1)), move.beats - 0.5 + extra);
  }
}
for (const ending of ENDINGS) {
  if (wanted(ending.id, 'ending')) strip(`${ending.name} (ending)`, new Director([], spot, { clip: getEndingClip(ending.id), timing, confused: lost }), confused ? 6.5 : 5);
}

function strip(title: string, director: Director, until: number): void {
  const antics = new Antics(director, spot);
  const section = document.createElement('section');
  section.innerHTML = `<h2>${title}</h2><div class="strip"></div>`;
  for (let i = 0; i < frames; i++) {
    const from = Number(query.get('from') ?? 0.4);
    const to = Number(query.get('to') ?? until);
    const beat = from + ((to - from) * i) / Math.max(1, frames - 1);
    lost.forEach((_, d) => {
      director.place(d, COUNT_IN + beat, placement);
      if (act && d === middle) antics.place(d, COUNT_IN + beat, placement, [act]);
      stage.place(d, placement);
    });
    if (team > 1) stage.render({ x: director.centreAt(COUNT_IN + beat), y: 1.05, width: 5.5, height: 3, from: 1.5 });
    else stage.render({ x: placement.x, y: 1.05, width: 2.5, height: 2.75, from: 1.5 });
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
