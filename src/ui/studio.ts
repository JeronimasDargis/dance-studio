import { activeGroup, dancersIn } from '../core/groups';
import { MAX_LEVEL, skillLevel, train, trainingCost } from '../core/progression';
import { sizeMultiplier } from '../core/scoring';
import { dismiss, hire, hireCost, MAX_TEAM, MIN_TEAM, nextRecruit, profiles, whoStandsWhere, withNext, withNextTrained } from '../core/team';
import { SKILLS, type Skill, type Student } from '../core/types';
import { getProfile } from '../data/students';
import { idle, newPlacement } from '../dance/director';
import { formation, type Spot } from '../dance/formation';
import { smooth } from '../dance/pose';
import { floorHeight } from '../dance/skeleton';
import type { App, Screen } from './app';
import { announce, h, money, plural, points, refill } from './dom';
import { groupBar } from './groups';
import { SKILL_NAMES } from './labels';
import { likelyWith } from './likely';
import { lineUpPanel } from './lineUp';

/** More than this and the names get smaller and the camera looks from higher up, to keep the rows apart. */
const FEW = 5;
/** Seconds two dancers take to change places. */
const WALK = 0.7;

export function studioScreen(app: App): Screen {
  let team = profiles(dancersIn(app.state));
  let tags: HTMLElement[] = [];
  /** Where each dancer is walking from and to, in team order. */
  let walks: { from: Spot; to: Spot; round: number }[] = [];
  let walked = WALK;
  /** The dancer the player is being asked about removing. */
  let leaving: string | null = null;

  const names = h('div', {});
  const nobody = h('div', { class: 'nobody' });
  const room = h('div', { class: 'studio-view' }, names, nobody);
  const cards = h('ul', { class: 'students', on: { keydown: moveBetweenClasses } });
  const joining = h('section', { class: 'joining', 'aria-labelledby': 'joining-title' });
  const heading = h('h2', { id: 'students-title' });
  const lineUpPlan = lineUpPanel(app, () => walk());
  const groups = groupBar(app, 'On the floor', () => {
    lineUp();
    draw();
  });
  const element = h(
    'main',
    { class: 'studio' },
    // Focus lands here, so Tab goes to the groups and the line-up first.
    h('h1', { class: 'sr-only' }, 'Studio'),
    groups.element,
    h('div', { class: 'studio-top' }, room, lineUpPlan.element),
    h(
      'section',
      { class: 'studio-body', 'aria-labelledby': 'students-title' },
      h('div', { class: 'section-head' }, heading, h('p', {}, 'Book a class to raise one skill. Turns, leaps and jumps mean fewer mistakes. Timing keeps everyone on the beat.')),
      joining,
      cards,
    ),
  );

  const book = (id: string, type: Skill) => {
    const before = app.state;
    app.update(train(before, id, type));
    if (app.state === before) return;
    const student = app.state.students.find((s) => s.id === id)!;
    announce(`${getProfile(id).name} trained ${SKILL_NAMES[type].toLowerCase()}, now level ${Math.floor(skillLevel(student.xp[type]))}. ${money(app.state.money)} left.`);
    draw();
  };
  const take = () => {
    const before = app.state;
    app.update(hire(before));
    if (app.state === before) return;
    const { students } = app.state;
    announce(`${getProfile(students.at(-1)!.id).name} joined${app.state.groups.length ? ' the main group' : ''}. You have ${plural(students.length, 'dancer')} and ${money(app.state.money)} left.`);
    lineUp();
    // The hire button goes once the team is full, so give the focus somewhere to land.
    draw(students.length >= MAX_TEAM ? `remove-${students.at(-1)!.id}` : undefined);
  };
  const ask = (id: string | null, focusKey: string) => {
    leaving = id;
    draw(focusKey);
  };
  const letGo = (id: string) => {
    const at = app.state.students.findIndex((s) => s.id === id);
    app.update(dismiss(app.state, id));
    leaving = null;
    const { students } = app.state;
    announce(`${getProfile(id).name} has left. You have ${plural(students.length, 'dancer')}.`);
    lineUp();
    draw(`remove-${students[Math.min(at, students.length - 1)].id}`);
  };

  // Hiring and leaving are about the whole team, so these go by the main group's routine whoever is on the floor.
  const likely = (students: readonly Student[]) => likelyWith(app.state.routine, students);
  const withRoutine = () => (!app.state.routine.length ? 'With a simple routine' : app.state.groups.length ? "With the main group's routine" : 'With your current routine');

  const draw = (focusKey?: string) => {
    const { students } = app.state;
    heading.textContent = students.length === 1 ? 'Your only dancer' : `Your ${students.length} dancers`;
    groups.draw();
    refill(joining, joinPanel());
    cards.classList.toggle('many', students.length > 4);
    refill(cards, students.map(card), focusKey);
  };

  function joinPanel() {
    const { students, money: funds } = app.state;
    if (students.length >= MAX_TEAM) return [h('div', {}, h('h2', { id: 'joining-title' }, 'The team is full'), h('p', {}, `${MAX_TEAM} dancers is the most a studio can have. Your size bonus is ${times(students.length)}.`))];
    const next = nextRecruit(app.state);
    const cost = hireCost(students.length);
    const short = cost > funds;
    return [
      h('div', {}, h('h2', { id: 'joining-title' }, h('i', { class: 'swatch', style: `background:${next.look.top}` }), `${next.name} wants to join`), h('p', {}, `${next.note}. A beginner, level 1 in every skill.`)),
      h(
        'dl',
        { class: 'forecast' },
        fact('Likely score now', points(likely(students))),
        fact(`When ${next.name} joins`, points(likely(withNext(app.state)))),
        fact('Once they catch up', points(likely(withNextTrained(app.state)))),
        fact('Size bonus', `${times(students.length)} to ${times(students.length + 1)}`),
      ),
      h(
        'button',
        {
          class: 'primary',
          'data-key': 'hire',
          'aria-disabled': short ? 'true' : undefined,
          title: short ? `You need ${money(cost - funds)} more` : undefined,
          on: {
            // Holding Enter down must not hire a whole queue.
            keydown: (e) => e.repeat && e.preventDefault(),
            click: () => (short ? announce(`Not enough money. ${plural(cost - funds, 'more pound')} needed.`) : take()),
          },
        },
        `Hire ${next.name} for ${money(cost)}`,
      ),
      h('p', { class: 'forecast-note' }, `${withRoutine()}. A score is the average dancer's points times the size bonus. Each hire costs ${money(hireCost(1))} for every dancer you already have.${app.state.groups.length ? ' Anyone new joins the main group only.' : ''}`),
    ];
  }

  function card(student: Student) {
    const { id } = student;
    const { name, note, look } = getProfile(id);
    const last = app.state.students.length <= MIN_TEAM;
    const inGroups = app.state.groups.filter((g) => g.lineUp.includes(id));
    const emptied = inGroups.filter((g) => g.lineUp.length === 1);
    const going = leaving === id;
    const removeButton = () =>
      h(
        'button',
        {
          class: 'quiet',
          'data-key': `remove-${id}`,
          'aria-label': `Remove ${name} from the team`,
          'aria-disabled': last ? 'true' : undefined,
          title: last ? 'A studio needs at least one dancer' : undefined,
          on: { click: () => (last ? announce('A studio needs at least one dancer.') : ask(id, `keep-${id}`)) },
        },
        'Remove',
      );
    const question = () =>
      h(
        'div',
        { class: 'leaving', role: 'group', 'aria-label': `Remove ${name}?`, on: { keydown: (e) => void (e.key === 'Escape' && ask(null, `remove-${id}`)) } },
        h('p', {}, `Remove ${name}? They leave for good, with everything they have learned, and there is no refund.`),
        h('p', {}, `${withRoutine()}, your likely score goes from ${points(likely(app.state.students))} to `, h('b', {}, points(likely(app.state.students.filter((s) => s.id !== id)))), `. Size bonus ${times(app.state.students.length)} to ${times(app.state.students.length - 1)}.`),
        inGroups.length > 0 &&
          h('p', {}, `${name} also leaves ${inGroups.map((g) => g.name).join(' and ')}.${emptied.length ? ` That leaves nobody in ${emptied.map((g) => g.name).join(' or ')}, which cannot perform until you choose new dancers for it.` : ''}`),
        h(
          'div',
          { class: 'actions' },
          h('button', { class: 'secondary', 'data-key': `keep-${id}`, on: { click: () => ask(null, `remove-${id}`) } }, `Keep ${name}`),
          h('button', { class: 'quiet', on: { click: () => letGo(id) } }, `Remove ${name}`),
        ),
      );
    return h(
      'li',
      { class: 'student' },
      h('div', { class: 'student-head' }, h('h2', {}, h('i', { class: 'swatch', style: `background:${look.top}` }), name), !going && removeButton()),
      going ? question() : [h('p', { class: 'student-note' }, note), inGroups.length > 0 && h('p', { class: 'in-groups' }, `In ${inGroups.map((g) => g.name).join(', ')}`), h('div', { class: 'skills' }, SKILLS.map((type) => skillRow(app.state.money, student.xp[type], type, id, name, book)))],
    );
  }

  /** The place each dancer should be in, in team order. */
  const targets = (): Spot[] => {
    const spots = formation(team.length);
    const order = whoStandsWhere(app.state);
    return team.map((_, i) => spots[order.indexOf(i)]);
  };
  /** Sends everyone to their place after a swap, one of the pair passing in front of the other. */
  const walk = () => {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let round = 0.6;
    walks = targets().map((to, i) => {
      const from = whereNow(i);
      const moving = from.x !== to.x || from.z !== to.z;
      if (moving) round = -round;
      return { from, to, round: moving ? round : 0 };
    });
    walked = calm ? WALK : 0;
  };
  const whereNow = (i: number): Spot => {
    const { from, to, round } = walks[i];
    const t = smooth(walked / WALK);
    return { x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t + Math.sin(Math.PI * t) * round };
  };

  /** Puts the current team on the floor. */
  const lineUp = () => {
    team = profiles(dancersIn(app.state));
    app.stage.setCast(team);
    app.stage.setRoom(0, team.length > 6 ? 1.4 : 0);
    walks = targets().map((to) => ({ from: to, to, round: 0 }));
    lineUpPlan.draw();
    refill(nobody, team.length ? [] : [h('p', {}, `Nobody is in ${activeGroup(app.state).name}. It keeps its routine, but it cannot perform until you choose dancers for it.`), h('button', { class: 'primary', on: { click: () => groups.edit() } }, 'Choose dancers')]);
    tags = team.map((s) => h('span', { class: 'name-tag' }, s.name));
    names.className = team.length > FEW ? 'names many' : 'names';
    names.replaceChildren(...tags);
  };
  draw();

  return {
    element,
    start() {
      app.stage.mount(room);
      app.stage.setPlace('studio');
      lineUp();
      const placement = newPlacement();
      let time = 0;
      app.animate((seconds) => {
        time += seconds;
        walked = Math.min(WALK, walked + seconds);
        team.forEach((_, i) => {
          idle(placement.pose, time, i);
          Object.assign(placement, whereNow(i));
          placement.yaw = placement.x * -5;
          placement.y = floorHeight(placement.pose);
          app.stage.place(i, placement);
        });
        // Dancers near the front look bigger and further out, so leave them more room.
        const margin = team.length > 6 ? 0.6 : 0.85;
        const width = Math.max(4.6, ...walks.map(({ to }) => 2 * (Math.abs(to.x) + margin) * (1 + to.z / 10)));
        app.stage.render({ x: 0, y: 0.95, width, height: team.length > 6 ? 5.8 : team.length > FEW ? 3.4 : 2.75, from: team.length > 6 ? 4.8 : team.length > FEW ? 2.6 : 1.6 });
        tags.forEach((tag, i) => {
          const { x, y } = app.stage.headOnScreen(i);
          tag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
        });
      });
    },
  };
}

const times = (teamSize: number) => `×${sizeMultiplier(teamSize)}`;
const fact = (name: string, value: string) => h('div', {}, h('dt', {}, name), h('dd', {}, value));

/** Arrow keys move between classes: up and down through the team, left and right through one dancer's skills. */
function moveBetweenClasses(e: KeyboardEvent): void {
  const [down, across] = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key] ?? [0, 0];
  const from = (e.target as HTMLElement).closest<HTMLElement>('.train');
  if (!from || (!down && !across)) return;
  const all = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('.train')];
  const near = all.filter((b) => (down ? b.dataset.skill === from.dataset.skill : b.dataset.student === from.dataset.student));
  const to = near[near.indexOf(from) + down + across];
  e.preventDefault();
  to?.focus();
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
            'data-student': id,
            'data-skill': type,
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
