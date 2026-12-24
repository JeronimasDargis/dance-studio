import { MAX_LEVEL, skillLevel, train, trainingCost } from '../core/progression';
import { SKILLS, type Skill } from '../core/types';
import { STUDENTS } from '../data/students';
import { idle, newPlacement } from '../dance/director';
import { floorHeight } from '../dance/skeleton';
import type { App, Screen } from './app';
import { announce, h, money, plural, refill } from './dom';
import { SKILL_NAMES } from './labels';

const SPACING = 1.5;

export function studioScreen(app: App): Screen {
  const tags = STUDENTS.map((s) => h('span', { class: 'name-tag' }, s.name));
  const room = h('div', { class: 'studio-view' }, tags);
  const cards = h('ul', { class: 'students' });
  const element = h(
    'main',
    { class: 'studio' },
    room,
    h(
      'section',
      { class: 'studio-body', 'aria-labelledby': 'students-title' },
      h(
        'div',
        { class: 'section-head' },
        h('h1', { id: 'students-title' }, 'Your students'),
        h('p', {}, 'Book a class to raise one skill. Turns, leaps and jumps mean fewer mistakes. Timing keeps everyone on the beat.'),
      ),
      cards,
    ),
  );

  const book = (id: string, type: Skill) => {
    const before = app.state;
    app.update(train(before, id, type));
    if (app.state === before) return;
    const student = app.state.students.find((s) => s.id === id)!;
    const name = STUDENTS.find((s) => s.id === id)!.name;
    announce(`${name} trained ${SKILL_NAMES[type].toLowerCase()}, now level ${Math.floor(skillLevel(student.xp[type]))}. ${money(app.state.money)} left.`);
    draw();
  };

  const draw = () => {
    refill(
      cards,
      STUDENTS.map((profile, i) => {
        const student = app.state.students[i];
        return h(
          'li',
          { class: 'student' },
          h('h2', {}, h('i', { class: 'swatch', style: `background:${profile.look.top}` }), profile.name),
          h('p', { class: 'student-note' }, profile.note),
          SKILLS.map((type) => skillRow(app.state.money, student.xp[type], type, profile.id, profile.name, book)),
        );
      }),
    );
  };
  draw();

  return {
    element,
    start() {
      app.stage.mount(room);
      app.stage.setPlace('studio');
      app.stage.setCast(STUDENTS);
      const placements = STUDENTS.map(() => newPlacement());
      let time = 0;
      app.animate((seconds) => {
        time += seconds;
        placements.forEach((p, i) => {
          idle(p.pose, time, i);
          p.x = (i - (STUDENTS.length - 1) / 2) * SPACING;
          p.z = i % 2 ? -0.35 : 0;
          p.yaw = p.x * -5;
          p.y = floorHeight(p.pose);
          app.stage.place(i, p);
        });
        app.stage.render({ x: 0, y: 0.95, width: SPACING * 4.3, height: 2.55, from: 1.35 });
        tags.forEach((tag, i) => {
          const { x, y } = app.stage.headOnScreen(i);
          tag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
        });
      });
    },
  };
}

function skillRow(funds: number, xp: number, type: Skill, id: string, name: string, book: (id: string, type: Skill) => void): HTMLElement {
  const exact = skillLevel(xp);
  const level = Math.floor(exact);
  const cost = trainingCost(xp);
  const done = level >= MAX_LEVEL;
  const short = !done && cost > funds;
  const progress = Math.round((exact - level) * 100);
  return h(
    'div',
    { class: `skill ${type}` },
    h('span', { class: 'skill-name' }, SKILL_NAMES[type]),
    h('span', { class: 'skill-level' }, h('span', { class: 'sr-only' }, 'level '), level),
    h(
      'span',
      { class: 'bar', role: 'img', 'aria-label': done ? 'Top level' : `${progress}% of the way to level ${level + 1}`, title: done ? 'Top level' : `${progress}% of the way to level ${level + 1}` },
      h('i', { style: `width:${done ? 100 : progress}%` }),
    ),
    done
      ? h('span', { class: 'skill-top' }, 'Top level')
      : h(
          'button',
          {
            class: 'train',
            'data-key': `train-${id}-${type}`,
            'aria-disabled': short ? 'true' : undefined,
            'aria-label': `Train ${name} in ${SKILL_NAMES[type].toLowerCase()} for ${money(cost)}${short ? ', not enough money' : ''}`,
            title: short ? `You need ${money(cost - funds)} more` : undefined,
            on: { click: () => (short ? announce(`Not enough money. ${plural(cost - funds, 'more pound')} needed.`) : book(id, type)) },
          },
          h('span', {}, 'Train'),
          h('b', {}, money(cost)),
        ),
  );
}
