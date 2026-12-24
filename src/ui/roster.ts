import { allGroups, groupsOf } from '../core/groups';
import { SKILLS, type Skill, type Student } from '../core/types';
import { getProfile } from '../data/students';
import type { App } from './app';
import { h, refill } from './dom';
import { SKILL_NAMES } from './labels';

const EVERYONE = 'everyone';
const NO_GROUP = 'none';
const CHOSEN = 'chosen';

export interface Roster {
  element: HTMLElement;
  /** Who to show, in order. */
  list(): Student[];
  /** Brings the names and numbers of the groups up to date. */
  draw(): void;
  /** Stops leaving anyone out. */
  showEveryone(): void;
  filtered(): boolean;
  focus(): void;
}

/** Two menus that narrow a list of dancers to one group and put it in order. Pass `chosen` to add those ticked as a choice. */
export function rosterTools(app: App, onChange: () => void, chosen?: () => ReadonlySet<string>): Roster {
  const show = h('select', { 'data-key': 'roster-show', on: { change: onChange } });
  const sort = h(
    'select',
    { on: { change: onChange } },
    h('option', { value: 'joined' }, 'First to join'),
    h('option', { value: 'name' }, 'Name'),
    SKILLS.map((skill) => h('option', { value: skill }, `Best at ${SKILL_NAMES[skill].toLowerCase()}`)),
  );
  const passes = (value: string, { id }: Student) =>
    value === EVERYONE || (value === CHOSEN ? chosen!().has(id) : value === NO_GROUP ? !groupsOf(app.state, id).length : groupsOf(app.state, id).some((g) => g.id === value));

  const draw = () => {
    const was = show.value || EVERYONE;
    const { students } = app.state;
    const options: [string, string][] = [[EVERYONE, 'Everyone'], ...(chosen ? [[CHOSEN, 'Chosen']] as [string, string][] : []), ...allGroups(app.state).map((g): [string, string] => [g.id, g.name]), [NO_GROUP, 'In no group']];
    refill(show, options.map(([value, name]) => h('option', { value }, `${name} (${students.filter((s) => passes(value, s)).length})`)));
    show.value = options.some(([value]) => value === was) ? was : EVERYONE;
  };
  draw();

  return {
    element: h('div', { class: 'roster-tools' }, h('label', {}, h('span', {}, 'Show'), show), h('label', {}, h('span', {}, 'Sort by'), sort)),
    draw,
    list() {
      const by = sort.value;
      const students = app.state.students.filter((s) => passes(show.value, s));
      if (by === 'name') students.sort((a, b) => getProfile(a.id).name.localeCompare(getProfile(b.id).name));
      else if (by !== 'joined') students.sort((a, b) => b.xp[by as Skill] - a.xp[by as Skill]);
      return students;
    },
    showEveryone: () => (show.value = EVERYONE),
    filtered: () => show.value !== EVERYONE,
    focus: () => show.focus(),
  };
}

/** Says which groups a dancer is in, and stands out when they are in none. */
export function groupTags(app: App, id: string): HTMLElement {
  const groups = groupsOf(app.state, id);
  return h('span', { class: 'group-tags' }, h('span', { class: 'sr-only' }, groups.length ? 'In ' : ''), groups.length ? groups.map((g, i) => [i > 0 && h('span', { class: 'sr-only' }, ', '), h('span', { class: 'group-tag' }, g.name)]) : h('span', { class: 'group-tag none' }, 'In no group'));
}

/** Up and Down move through a column of controls, Home and End to its ends. True if it dealt with the key. */
export function moveThrough(e: KeyboardEvent, column: HTMLElement[]): boolean {
  const at = column.indexOf(e.target as HTMLElement);
  const to = { ArrowUp: at - 1, ArrowDown: at + 1, Home: 0, End: column.length - 1 }[e.key];
  if (at < 0 || to === undefined) return false;
  e.preventDefault();
  column[to]?.focus();
  return true;
}
