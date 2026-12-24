import { activeGroup, dancersIn, MAIN } from '../core/groups';
import { knowledgeOf, knowsAll } from '../core/knowledge';
import type { GameState, SavedRoutine } from '../core/progression';
import { cleanName, MAX_NAME } from '../core/names';
import { deleteRoutine, findSaved, hasUnsavedWork, isCurrent, loadRoutine, renameRoutine, saveRoutine } from '../core/savedRoutines';
import { likelyScore } from '../core/scoring';
import { getEnding } from '../data/endings';
import { getMove } from '../data/moves';
import { getTrack } from '../music/tracks';
import type { App } from './app';
import { h, plural, points, refill } from './dom';

/** A question or a name box open on one routine. Only one is open at a time. */
type Pending = { kind: 'load' | 'replace' | 'delete' | 'rename'; name: string } | { kind: 'overwrite'; name: string } | null;

export interface SavedRoutinesDialog {
  element: HTMLDialogElement;
  /** Opens with focus on the name box, or on the list. */
  open(at: 'name' | 'list'): void;
}

/** The dialog for saving the current routine and managing the saved ones. */
export function savedRoutinesDialog(app: App, onChange: () => void): SavedRoutinesDialog {
  let pending: Pending = null;
  const status = h('p', { class: 'dialog-status', role: 'status' });
  const body = h('div', {});
  const nameBox = h('input', { id: 'routine-name', type: 'text', maxlength: MAX_NAME, autocomplete: 'off', placeholder: 'Such as Spring showcase' });
  const element = h(
    'dialog',
    { class: 'saved', 'aria-labelledby': 'saved-title' },
    h('div', { class: 'saved-head' }, h('h2', { id: 'saved-title' }, 'Saved routines'), h('button', { class: 'quiet', on: { click: () => element.close() } }, 'Close')),
    body,
    status,
  );
  element.addEventListener('close', onChange);
  // Escape first backs out of an open question or name box, then closes the dialog.
  element.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !pending) return;
    e.preventDefault();
    cancel();
  });

  const keyFor = (name: string, action: string) => `${action}:${app.state.savedRoutines.findIndex((r) => r.name === name)}`;
  const focus = (key: string) => [...body.querySelectorAll<HTMLElement>('[data-key]')].find((el) => el.dataset.key === key)?.focus();
  const ask = (next: Pending) => {
    pending = next;
    status.textContent = '';
    draw();
    focus('answer');
    if (next?.kind === 'rename') body.querySelector<HTMLInputElement>('.rename input')?.select();
  };
  const cancel = () => {
    const was = pending;
    pending = null;
    status.textContent = '';
    draw();
    if (was?.kind === 'overwrite') nameBox.focus();
    else if (was) focus(keyFor(was.name, was.kind));
  };
  const apply = (next: GameState, message: string) => {
    pending = null;
    app.update(next);
    status.textContent = message;
    draw();
    onChange();
  };

  const save = (sure = false) => {
    const name = cleanName(nameBox.value);
    if (!name) {
      status.textContent = 'Type a name first.';
      return nameBox.focus();
    }
    const clash = findSaved(app.state.savedRoutines, name);
    if (clash && !isCurrent(app.state, clash) && !sure) return ask({ kind: 'overwrite', name });
    apply(saveRoutine(app.state, name), `Saved as ${name}.`);
    nameBox.value = name;
    focus(keyFor(name, 'load'));
  };
  const load = (name: string, sure = false) => {
    if (!sure && hasUnsavedWork(app.state)) return ask({ kind: 'load', name });
    pending = null;
    app.update(loadRoutine(app.state, name));
    element.close();
    onChange();
  };
  const replace = (name: string) => {
    apply(saveRoutine(app.state, name), `${name} now has your current moves and ending.`);
    focus(keyFor(name, 'load'));
  };
  const remove = (name: string) => {
    const at = app.state.savedRoutines.findIndex((r) => r.name === name);
    apply(deleteRoutine(app.state, name), `${name} deleted.`);
    const left = app.state.savedRoutines.length;
    if (left) focus(`load:${Math.min(at, left - 1)}`);
    else if (activeGroup(app.state).routine.length) nameBox.focus();
    else element.querySelector<HTMLElement>('.saved-head button')?.focus();
  };
  const rename = (name: string, typed: string) => {
    const next = cleanName(typed);
    const clash = findSaved(app.state.savedRoutines, next);
    if (!next) return void (status.textContent = 'Type a name first.');
    if (clash && clash.name !== name) return void (status.textContent = `You already have a routine called ${clash.name}.`);
    apply(renameRoutine(app.state, name, next), `Renamed to ${next}.`);
    focus(keyFor(next, 'rename'));
  };

  const question = (text: string, yes: string, no: string, onYes: () => void) =>
    h(
      'div',
      { class: 'question', role: 'group', 'aria-label': text },
      h('p', {}, text),
      // The safe answer has the focus, so a stray Enter changes nothing.
      h('button', { class: 'secondary', type: 'button', 'data-key': 'answer', on: { click: cancel } }, no),
      h('button', { class: 'primary', type: 'button', on: { click: onYes } }, yes),
    );

  function row(routine: SavedRoutine, i: number): HTMLElement {
    const { name, moves } = routine;
    const { state } = app;
    const now = activeGroup(state);
    const dancers = dancersIn(state);
    const same = isCurrent(state, routine);
    const open = pending && pending.kind !== 'overwrite' && pending.name === name ? pending.kind : null;
    if (open === 'rename') {
      const input = h('input', { type: 'text', maxlength: MAX_NAME, value: name, autocomplete: 'off', 'aria-label': `New name for ${name}`, 'data-key': 'answer' });
      return h(
        'li',
        {},
        h(
          'form',
          { class: 'rename', on: { submit: (e) => (e.preventDefault(), rename(name, input.value)) } },
          input,
          h('button', { class: 'primary', type: 'submit' }, 'Rename'),
          h('button', { class: 'secondary', type: 'button', on: { click: cancel } }, 'Cancel'),
        ),
      );
    }
    const button = (action: 'load' | 'rename' | 'replace' | 'delete', label: string, onClick: () => void, cls = 'quiet') =>
      h('button', { class: cls, 'data-key': `${action}:${i}`, 'aria-label': `${label} ${name}`, on: { click: onClick } }, label);
    return h(
      'li',
      {},
      h(
        'div',
        { class: 'saved-about' },
        h('h3', {}, name, same && h('span', { class: 'saved-now' }, 'On the floor now')),
        h('p', {}, `${moves.map((m) => getMove(m).name).join(', ')}. Ending: ${getEnding(routine.ending).name}. Music: ${getTrack(routine.track).name}.`),
        h('p', {}, `${plural(moves.length, 'move')}${dancers.length ? `, about ${points(likelyScore(moves.map(getMove), dancers))} points with ${now.id === MAIN ? 'the main group' : now.name}. ${knowledgeOf(state, { moves, ending: routine.ending }, dancers).filter(knowsAll).length} of ${dancers.length} ${dancers.length === 1 ? 'knows' : 'know'} it` : ''}`),
      ),
      open === 'load' && question('The routine you are working on is not saved. Load this one and lose it?', 'Load anyway', 'Keep working', () => load(name, true)),
      open === 'replace' && question(`Replace ${name} with the routine you are working on?`, 'Replace', 'Keep it as it is', () => replace(name)),
      open === 'delete' && question(`Delete ${name} for good?`, 'Delete', 'Keep it', () => remove(name)),
      !open &&
        h(
          'div',
          { class: 'actions' },
          button('load', 'Load', () => load(name), 'secondary'),
          button('rename', 'Rename', () => ask({ kind: 'rename', name })),
          now.routine.length > 0 && !same && button('replace', 'Replace', () => ask({ kind: 'replace', name })),
          button('delete', 'Delete', () => ask({ kind: 'delete', name })),
        ),
    );
  }

  const draw = () => {
    const { state } = app;
    const { routine } = activeGroup(state);
    refill(body, [
      routine.length > 0 &&
        h(
          'form',
          { class: 'save-form', on: { submit: (e) => (e.preventDefault(), save()) } },
          h('label', { for: 'routine-name' }, 'Save the current routine as'),
          h('div', {}, nameBox, h('button', { class: 'primary', type: 'submit' }, 'Save')),
          pending?.kind === 'overwrite' && question(`You already have ${findSaved(state.savedRoutines, pending.name)?.name}. Replace it with this one?`, 'Replace', 'Pick another name', () => save(true)),
        ),
      state.savedRoutines.length
        ? h('ul', { class: 'saved-list' }, state.savedRoutines.map(row))
        : h('p', { class: 'saved-empty' }, routine.length ? 'Nothing saved yet. Name this routine to keep it.' : 'Nothing saved yet. Add some moves, then save them here.'),
    ]);
  };

  return {
    element,
    open(at) {
      pending = null;
      status.textContent = '';
      nameBox.value = activeGroup(app.state).routineName ?? '';
      draw();
      element.showModal();
      if (at === 'name' || !app.state.savedRoutines.length) {
        nameBox.focus();
        nameBox.select();
      } else focus('load:0');
    },
  };
}
