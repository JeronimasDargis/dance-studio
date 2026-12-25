import { activeGroup, allGroups, dancersIn, editGroup, everyoneInMain, groupsOf, MAIN, MAX_STUDIO, notInMain } from '../core/groups';
import { MAX_LEVEL, skillLevel, train, trainingCost } from '../core/progression';
import { sizeMultiplier } from '../core/scoring';
import { dismiss, hire, hireCost, MIN_STUDIO, nextRecruit, profiles, whoStandsWhere, withNext, withNextTrained } from '../core/team';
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
import { pastNotes } from './pastNotes';
import { portrait } from './portrait';
import { FEW, roomDepth, roomShot } from './room';
import { groupTags, moveThrough, rosterTools } from './roster';

/** Seconds two dancers take to change places. */
const WALK = 0.7;

export function studioScreen(app: App): Screen {
  let team = profiles(dancersIn(app.state));
  let tags: HTMLElement[] = [];
  /** Where each dancer is walking from and to, in team order. */
  let walks: { from: Spot; to: Spot; round: number }[] = [];
  let walked = WALK;
  /** The dancer the player is being asked about letting go. */
  let leaving: string | null = null;

  const names = h('div', {});
  const nobody = h('div', { class: 'nobody' });
  const room = h('div', { class: 'studio-view' }, names, nobody);
  const cards = h('ul', { class: 'students', on: { keydown: moveBetweenDancers } });
  const roster = rosterTools(app, () => {
    leaving = null;
    draw();
  });
  const joining = h('section', { class: 'joining', 'aria-labelledby': 'joining-title' });
  const heading = h('h2', { id: 'students-title' });
  const lineUpPlan = lineUpPanel(app, () => walk());
  const groups = groupBar(
    app,
    'On the floor',
    () => {
      lineUp();
      draw();
    },
    () => {
      // A group could once hold only ten, so a full studio may have others waiting.
      const others = app.state.active === MAIN ? notInMain(app.state) : [];
      const who = others.length === 1 ? getProfile(others[0]).name : `the other ${others.length}`;
      return others.length > 0 && h('button', { class: 'quiet', 'data-key': 'add-rest', 'aria-label': `Add ${who} to the main group`, on: { click: addRest } }, `+ Add ${who}`);
    },
  );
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
      roster.element,
      h('p', { class: 'keys-hint' }, 'Up and Down move between dancers, Left and Right between their classes, Home and End to the first and last. Escape goes back to the menus.'),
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
    const { id } = students.at(-1)!;
    // Never hire someone into a list that hides them.
    if (!roster.list().includes(students.at(-1)!)) roster.showEveryone();
    announce(`${getProfile(id).name} joined the main group. You have ${plural(students.length, 'dancer')} and ${money(app.state.money)} left.`);
    lineUp();
    // The hire button goes once the studio is full, so give the focus somewhere to land.
    draw(students.length >= MAX_STUDIO ? `remove-${id}` : undefined);
  };
  function addRest(): void {
    const others = notInMain(app.state);
    app.update(everyoneInMain(app.state));
    announce(`${plural(others.length, 'dancer')} added. The main group has ${plural(app.state.lineUp.length, 'dancer')}.`);
    lineUp();
    draw();
    element.querySelector<HTMLElement>('[data-key=group-edit]')?.focus();
  }
  const ask = (id: string | null, focusKey: string) => {
    leaving = id;
    draw(focusKey);
  };
  const letGo = (id: string) => {
    const at = roster.list().findIndex((s) => s.id === id);
    app.update(dismiss(app.state, id));
    leaving = null;
    const { students } = app.state;
    announce(`${getProfile(id).name} has left the studio. You have ${plural(students.length, 'dancer')}.`);
    lineUp();
    if (!roster.list().length) roster.showEveryone();
    const shown = roster.list();
    draw(`remove-${shown[Math.min(at, shown.length - 1)].id}`);
  };
  /** The gentle alternative to letting someone go: they leave the group on the floor and nothing else. */
  const takeOut = (id: string) => {
    const { id: group, name, lineUp: places } = activeGroup(app.state);
    app.update(editGroup(app.state, group, name, places.filter((other) => other !== id)));
    leaving = null;
    announce(`${getProfile(id).name} is out of ${name}, and still in the studio.`);
    lineUp();
    draw(`remove-${id}`);
  };

  // Hiring and leaving go by the main group and its routine, whoever is on the floor.
  const likely = (students: readonly Student[]) => likelyWith(app.state.routine, students);
  const withRoutine = () => (!app.state.routine.length ? 'With a simple routine' : app.state.groups.length ? "With the main group's routine" : 'With your current routine');

  /** Arrow keys move up and down through the dancers, and left and right through one dancer's classes. */
  function moveBetweenDancers(e: KeyboardEvent): void {
    const from = e.target as HTMLElement;
    if (e.key === 'Escape' && !leaving) return roster.focus();
    const { skill, student } = from.dataset;
    const all = [...cards.querySelectorAll<HTMLElement>('.train')];
    const column = skill ? all.filter((b) => b.dataset.skill === skill) : [...cards.querySelectorAll<HTMLElement>('.let-go')];
    const across = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (moveThrough(e, column) || !across || !skill) return;
    const row = all.filter((b) => b.dataset.student === student);
    e.preventDefault();
    row[row.indexOf(from) + across]?.focus();
  }

  const draw = (focusKey?: string) => {
    const { students } = app.state;
    heading.textContent = students.length === 1 ? 'Your only dancer' : `Your ${students.length} dancers`;
    roster.draw();
    roster.element.hidden = students.length <= FEW && !roster.filtered();
    const shown = roster.list();
    groups.draw();
    refill(joining, joinPanel());
    cards.classList.toggle('many', students.length > 4);
    refill(cards, shown.length ? shown.map(card) : [h('li', { class: 'nobody-here' }, 'Nobody to show here.')], focusKey);
  };

  function joinPanel() {
    const { students, money: funds } = app.state;
    if (students.length >= MAX_STUDIO) return [h('div', {}, h('h2', { id: 'joining-title' }, 'The studio is full'), h('p', {}, `${MAX_STUDIO} dancers is the most a studio can employ.`))];
    const main = dancersIn(app.state, app.state);
    const next = nextRecruit(app.state);
    const cost = hireCost(students.length);
    const short = cost > funds;
    return [
      h('div', {}, h('h2', { id: 'joining-title' }, portrait(next), `${next.name} wants to join`), h('p', {}, `${next.note}. A beginner, level 1 in every skill.`)),
      h(
        'dl',
        { class: 'forecast' },
        fact('Likely score now', main.length ? points(likely(main)) : '-'),
        fact(`When ${next.name} joins`, points(likely(withNext(app.state)))),
        main.length > 0 && fact('Once they catch up', points(likely(withNextTrained(app.state)))),
        fact('Size bonus', `${times(main.length)} to ${times(main.length + 1)}`),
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
      h('p', { class: 'forecast-note' }, `${withRoutine()}. A score is the average dancer's points times the size bonus. Anyone new joins the main group. Each hire costs ${money(hireCost(1))} for every dancer in the studio.`),
    ];
  }

  function card(student: Student) {
    const { id } = student;
    const profile = getProfile(id);
    const { name, note } = profile;
    const last = app.state.students.length <= MIN_STUDIO;
    const inGroups = groupsOf(app.state, id);
    const onFloor = activeGroup(app.state);
    const main = dancersIn(app.state, app.state);
    const emptied = inGroups.filter((g) => g.lineUp.length === 1);
    const going = leaving === id;
    const removeButton = () =>
      h(
        'button',
        {
          class: 'quiet let-go',
          'data-key': `remove-${id}`,
          'aria-label': `Let ${name} go from the studio`,
          'aria-disabled': last ? 'true' : undefined,
          title: last ? 'A studio needs at least one dancer' : undefined,
          on: { click: () => (last ? announce('A studio needs at least one dancer.') : ask(id, `keep-${id}`)) },
        },
        'Let go',
      );
    const question = () =>
      h(
        'div',
        { class: 'leaving', role: 'group', 'aria-label': `Let ${name} go for good?`, on: { keydown: (e) => void (e.key === 'Escape' && (e.stopPropagation(), ask(null, `remove-${id}`))) } },
        h('p', {}, h('b', {}, `Let ${name} go for good?`), ' They leave the studio with everything they have learned. There is no refund and they never come back.'),
        main.includes(student) &&
          main.length > 1 &&
          h('p', {}, `${withRoutine()}, ${app.state.groups.length ? "the main group's" : 'your'} likely score goes from ${points(likely(main))} to `, h('b', {}, points(likely(main.filter((s) => s !== student)))), `. Size bonus ${times(main.length)} to ${times(main.length - 1)}.`),
        inGroups.length > 0 &&
          (allGroups(app.state).length > 1 || emptied.length > 0) &&
          h('p', {}, `${name} also leaves ${inGroups.map((g) => g.name).join(' and ')}.${emptied.length ? ` That leaves nobody in ${emptied.map((g) => g.name).join(' or ')}, which cannot perform until you choose new dancers for it.` : ''}`),
        h(
          'div',
          { class: 'actions' },
          h('button', { class: 'secondary', 'data-key': `keep-${id}`, on: { click: () => ask(null, `remove-${id}`) } }, `Keep ${name}`),
          h('button', { class: 'quiet', on: { click: () => letGo(id) } }, `Let ${name} go for good`),
        ),
        inGroups.some((g) => g.id === onFloor.id) &&
          onFloor.lineUp.length > 1 &&
          h('p', { class: 'instead' }, `Or keep them in the studio and `, h('button', { class: 'link', on: { click: () => takeOut(id) } }, `only take them out of ${onFloor.id === MAIN ? 'the main group' : onFloor.name}`), '.'),
      );
    // With one group and everyone in it, there is nothing to tell apart.
    const tagged = app.state.groups.length > 0 || main.length < app.state.students.length;
    return h(
      'li',
      { class: 'student' },
      h('div', { class: 'student-head' }, h('h2', {}, portrait(profile), h('span', {}, name, tagged && groupTags(app, id))), !going && removeButton()),
      going ? question() : [h('p', { class: 'student-note' }, note), h('div', { class: 'skills' }, SKILLS.map((type) => skillRow(app.state.money, student.xp[type], type, id, name, book))), h('p', { class: 'attendance' }, attendance(id)), pastNotes(app.state.pastNotes[id], `past-${id}`)],
    );
  }

  const attendance = (id: string) => {
    const { attended, missed } = app.state.attendance[id] ?? { attended: 0, missed: 0 };
    return attended + missed ? `Came to ${attended} of ${plural(attended + missed, 'rehearsal')}` : 'No rehearsals yet';
  };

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
    app.stage.setRoom(0, roomDepth(team.length));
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
        app.stage.render(roomShot(walks.map(({ to }) => to)));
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
