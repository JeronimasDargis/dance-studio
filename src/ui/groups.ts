import { activeGroup, allGroups, chooseGroup, createGroup, dancersIn, deleteGroup, editGroup, MAIN, MAIN_NAME, MAX_GROUP_NAME, MAX_GROUPS, MAX_IN_GROUP, nameProblem, suggestName, type Group } from '../core/groups';
import { groupKnowledge, knowsAll } from '../core/knowledge';
import { cleanName } from '../core/names';
import { skillLevel } from '../core/progression';
import { hasUnsavedWork } from '../core/savedRoutines';
import { sizeMultiplier } from '../core/scoring';
import { SKILLS, type Student } from '../core/types';
import { getProfile } from '../data/students';
import type { App } from './app';
import { announce, h, plural, points, refill } from './dom';
import { SKILL_NAMES } from './labels';
import { likelyWith } from './likely';
import { portrait } from './portrait';
import { groupTags, moveThrough, rosterTools } from './roster';

export interface GroupBar {
  element: HTMLElement;
  draw(): void;
  /** Opens the dialog for changing the active group. */
  edit(): void;
}

/** Such as "4 dancers, about 794", or what stops the group from performing. */
function standing(app: App, group: Group): string {
  const dancers = dancersIn(app.state, group);
  if (!dancers.length) return 'Nobody in it';
  return `${plural(dancers.length, 'dancer')}, ${group.routine.length ? `about ${points(likelyWith(group.routine, dancers))}` : 'no routine yet'}`;
}

/** How many in a group have some of its routine to learn. */
const behind = (app: App, group: Group) => (group.routine.length ? groupKnowledge(app.state, group).filter((k) => !knowsAll(k)).length : 0);

/** The choice of group at the top of a screen. The one chosen is the one being edited, and the one that performs. `extra` can add a tool of the screen's own. */
export function groupBar(app: App, title: string, onChange: () => void, extra: () => HTMLElement | false = () => false): GroupBar {
  const body = h('div', { class: 'groups-body' });
  const changed = (focusKey: string) => {
    onChange();
    draw(focusKey);
  };
  const dialog = groupDialog(app, changed);
  const choose = (group: Group) => {
    if (group.id === app.state.active) return;
    app.update(chooseGroup(app.state, group.id));
    announce(`${group.name}. ${standing(app, group)}.`);
    changed(`group-${group.id}`);
  };

  function draw(focusKey?: string): void {
    const { state } = app;
    const now = activeGroup(state);
    const full = state.groups.length >= MAX_GROUPS;
    refill(
      body,
      [
        h('h2', { id: 'groups-title' }, title),
        h(
          'div',
          { class: 'group-choices', role: 'group', 'aria-labelledby': 'groups-title' },
          allGroups(state).map((g) =>
            h(
              'button',
              { class: `group-choice${dancersIn(state, g).length ? '' : ' empty'}`, 'data-key': `group-${g.id}`, 'aria-pressed': String(g.id === now.id), on: { click: () => choose(g) } },
              h('b', {}, g.name),
              behind(app, g) > 0 && h('i', { class: 'to-learn', title: 'Dancers who do not know all of the routine yet' }, `${behind(app, g)} to learn`),
              h('span', {}, standing(app, g), dancersIn(state, g).length && g.routine.length ? h('span', { class: 'sr-only' }, ' points') : null),
            ),
          ),
        ),
        h(
          'div',
          { class: 'group-tools' },
          extra(),
          h('button', { class: 'quiet', 'data-key': 'group-edit', 'aria-haspopup': 'dialog', on: { click: () => dialog.edit(now.id) } }, 'Edit group'),
          h(
            'button',
            {
              class: 'quiet',
              'data-key': 'group-new',
              'aria-haspopup': 'dialog',
              'aria-disabled': full ? 'true' : undefined,
              title: full ? `${MAX_GROUPS} groups beside the main one is the most` : undefined,
              on: { click: () => (full ? announce(`${MAX_GROUPS} groups beside the main one is the most. Delete one to make another.`) : dialog.create()) },
            },
            '+ New group',
          ),
        ),
      ],
      focusKey,
    );
  }
  draw();
  return { element: h('section', { class: 'groups', 'aria-label': 'Groups' }, body, dialog.element), draw: () => draw(), edit: () => dialog.edit(app.state.active) };
}

/** The dialog for making a sub-group, or choosing who is in any group. The main group cannot be renamed or deleted. */
function groupDialog(app: App, onDone: (focusKey: string) => void) {
  /** The group being changed, or null for a new one. */
  let editing: Group | null = null;
  let members = new Set<string>();
  let deleting = false;

  const title = h('h2', { id: 'group-dialog-title' });
  const intro = h('p', { class: 'group-intro' });
  const nameBox = h('input', { id: 'group-name', type: 'text', maxlength: MAX_GROUP_NAME, autocomplete: 'off' });
  const nameRow = h('div', { class: 'group-name' }, h('label', { for: 'group-name' }, 'Name'), nameBox);
  const list = h('ul', { class: 'members', on: { keydown: (e) => moveThrough(e, [...list.querySelectorAll('input')]) } });
  const roster = rosterTools(app, () => drawList(), () => members);
  const totals = h('div', { class: 'group-totals' });
  const status = h('p', { class: 'dialog-status', role: 'status' });
  const foot = h('div', { class: 'group-foot' });
  const element = h(
    'dialog',
    { class: 'saved group-dialog', 'aria-labelledby': 'group-dialog-title' },
    h(
      'form',
      { on: { submit: (e) => (e.preventDefault(), save()) } },
      h('div', { class: 'saved-head' }, title, h('button', { class: 'quiet', type: 'button', on: { click: () => element.close() } }, 'Cancel')),
      nameRow,
      intro,
      roster.element,
      h('div', { class: 'member heads', 'aria-hidden': 'true' }, h('span', {}, 'Dancer'), SKILLS.map((skill) => h('span', { class: skill }, SKILL_NAMES[skill]))),
      list,
      totals,
      status,
      foot,
    ),
  );
  // Escape first backs out of the question about deleting, then closes the dialog.
  element.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !deleting) return;
    e.preventDefault();
    ask(false);
  });

  const dancers = () => app.state.students.filter((s) => members.has(s.id));
  const ask = (sure: boolean) => {
    deleting = sure;
    drawFoot(sure ? 'group-keep' : 'group-delete');
  };

  function save(): void {
    const before = app.state;
    const problem = editing?.id === MAIN ? null : nameProblem(before, nameBox.value, editing?.id);
    if (problem) {
      status.textContent = problem;
      return nameBox.focus();
    }
    if (!members.size) {
      status.textContent = 'Choose at least one dancer.';
      return list.querySelector('input')?.focus();
    }
    const name = editing?.id === MAIN ? MAIN_NAME : cleanName(nameBox.value, MAX_GROUP_NAME);
    app.update(editing ? editGroup(before, editing.id, name, [...members]) : createGroup(before, name, [...members]));
    element.close();
    announce(`${name} ${editing ? 'changed' : 'created'}, with ${plural(members.size, 'dancer')}.`);
    onDone(editing ? 'group-edit' : `group-${app.state.active}`);
  }
  function remove(group: Group): void {
    app.update(deleteGroup(app.state, group.id));
    element.close();
    announce(`${group.name} deleted. Everyone is still in the studio.`);
    onDone(`group-${app.state.active}`);
  }

  /** Ticks everyone, as far as they fit. Nothing changes until the player saves. */
  function everyone(): void {
    for (const { id } of app.state.students) if (members.size < MAX_IN_GROUP) members.add(id);
    status.textContent = '';
    drawList();
    drawTotals();
    drawFoot();
    foot.querySelector<HTMLElement>('.primary')?.focus();
    announce(`${plural(members.size, 'dancer')} chosen.`);
  }

  function drawList(): void {
    roster.draw();
    const shown = roster.list();
    refill(
      list,
      shown.length ? shown.map(memberRow) : [h('li', { class: 'nobody-here' }, 'Nobody to show here.')],
    );
    list.scrollTop = 0;
  }
  function memberRow(student: Student): HTMLElement {
    const profile = getProfile(student.id);
    const { name } = profile;
    const box = h('input', {
      type: 'checkbox',
      checked: members.has(student.id),
      on: {
        change: () => {
          if (box.checked && members.size >= MAX_IN_GROUP) {
            box.checked = false;
            status.textContent = `${MAX_IN_GROUP} is the most in a group. Untick someone to make room for ${name}.`;
            return;
          }
          if (box.checked) members.add(student.id);
          else members.delete(student.id);
          status.textContent = '';
          roster.draw();
          drawTotals();
          if (!deleting) drawFoot();
        },
      },
    });
    return h(
      'li',
      {},
      h(
        'label',
        { class: 'member' },
        h('span', { class: 'member-name' }, box, portrait(profile), h('span', { class: 'member-who' }, name), groupTags(app, student.id)),
        SKILLS.map((skill) => {
          const level = Math.floor(skillLevel(student.xp[skill]));
          return h('span', { class: skill }, h('span', { class: 'sr-only' }, `${SKILL_NAMES[skill]} `), h('span', { class: 'level', style: `--level:${level / 20}` }, level));
        }),
      ),
    );
  }

  function drawTotals(): void {
    const chosen = dancers();
    const average = (skill: (typeof SKILLS)[number]) => chosen.reduce((sum, s) => sum + Math.floor(skillLevel(s.xp[skill])), 0) / chosen.length;
    // A new group starts with the main group's routine, so that is the one to judge it by.
    const { routine } = editing ?? app.state;
    const how = !routine.length ? 'With a simple routine, until it has its own' : editing ? 'With its current routine' : "With the main group's routine, which it starts with";
    refill(totals, [
      h(
        'div',
        { class: 'member average' },
        h('b', {}, `${chosen.length} of ${app.state.students.length} chosen`),
        SKILLS.map((skill) => h('span', { class: skill }, h('span', { class: 'sr-only' }, `${SKILL_NAMES[skill]} `), h('b', { class: 'level', style: `--level:${chosen.length ? average(skill) / 20 : 0}` }, chosen.length ? String(Math.round(average(skill) * 10) / 10) : '-'))),
      ),
      h(
        'dl',
        { class: 'forecast' },
        h('div', {}, h('dt', {}, 'Likely score'), h('dd', {}, chosen.length ? points(likelyWith(routine, chosen)) : '-')),
        editing?.id !== MAIN && h('div', {}, h('dt', {}, 'Main group, same routine'), h('dd', {}, app.state.lineUp.length ? points(likelyWith(routine, dancersIn(app.state, app.state))) : '-')),
        h('div', {}, h('dt', {}, 'Size bonus'), h('dd', {}, chosen.length ? `×${sizeMultiplier(chosen.length)}` : '-')),
      ),
      h('p', {}, `${how}.`),
    ]);
  }

  function drawFoot(focusKey?: string): void {
    const group = editing;
    refill(
      foot,
      [
        group && deleting
          ? h(
              'div',
              { class: 'question', role: 'group', 'aria-label': `Delete ${group.name}?` },
              h('p', {}, `Delete ${group.name}? Its dancers stay in the studio.${hasUnsavedWork(app.state, group) ? ' Its routine is not saved, so that will be lost.' : ''}`),
              h('button', { class: 'secondary', type: 'button', 'data-key': 'group-keep', on: { click: () => ask(false) } }, 'Keep it'),
              h('button', { class: 'primary', type: 'button', on: { click: () => remove(group) } }, 'Delete'),
            )
          : [
              group && group.id !== MAIN && h('button', { class: 'quiet', type: 'button', 'data-key': 'group-delete', on: { click: () => ask(true) } }, 'Delete group'),
              h('button', { class: 'quiet', type: 'button', 'data-key': 'group-everyone', disabled: members.size >= Math.min(MAX_IN_GROUP, app.state.students.length), on: { click: everyone } }, 'Choose everyone'),
              h('button', { class: 'primary', type: 'submit' }, group ? 'Save changes' : 'Create group'),
            ],
      ],
      focusKey,
    );
  }

  function open(group: Group | null): void {
    editing = group;
    deleting = false;
    members = new Set(group?.lineUp);
    title.textContent = group ? `Edit ${group.name}` : 'New group';
    nameRow.hidden = group?.id === MAIN;
    intro.textContent = `Up to ${MAX_IN_GROUP} dancers, who can be in other groups too.${group ? ' Anyone you untick stays in the studio.' : ''}`;
    nameBox.value = group?.name ?? suggestName(app.state);
    status.textContent = '';
    roster.showEveryone();
    drawList();
    drawTotals();
    drawFoot();
    element.showModal();
    if (group) list.querySelector('input')?.focus();
    else {
      nameBox.focus();
      nameBox.select();
    }
  }

  return { element, create: () => open(null), edit: (id: string) => open(allGroups(app.state).find((g) => g.id === id) ?? null) };
}
