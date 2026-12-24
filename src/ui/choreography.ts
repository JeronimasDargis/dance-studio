import { skillLevel } from '../core/progression';
import { addMove, MAX_ROUTINE, removeMove, reorderMove } from '../core/routine';
import { hasUnsavedWork, isChanged, saveRoutine } from '../core/savedRoutines';
import { likelyScore, movePoints, outcomeChances } from '../core/scoring';
import { MOVE_TYPES, skillFor } from '../core/types';
import { ENDINGS, getEnding, getEndingClip, type EndingDefinition } from '../data/endings';
import { getClip, getMove, MOVES, type MoveDefinition } from '../data/moves';
import { STUDENTS } from '../data/students';
import { COUNT_IN, Director, newPlacement } from '../dance/director';
import { BEATS_PER_SECOND } from '../dance/tempo';
import type { App, Screen } from './app';
import { announce, h, points, refill } from './dom';
import { TYPE_NAMES, TYPE_NOTES } from './labels';
import { savedRoutinesDialog } from './savedRoutines';

/** What is being dragged: a move from the list, or a place in the routine. */
type Drag = { kind: 'move'; id: string } | { kind: 'slot'; index: number };

export function choreographyScreen(app: App): Screen {
  let shown: MoveDefinition | EndingDefinition = getMove(app.state.routine.at(-1) ?? 'pirouette');
  let drag: Drag | null = null;

  const view = h('div', { class: 'preview-view' });
  const about = h('div', { class: 'preview-about' });
  const slots = h('ol', { class: 'slots', 'aria-label': 'Your routine, in order' });
  const summary = h('div', { class: 'routine-summary' });

  let director = new Director([]);
  let beat = 0;
  const spot = [{ x: 0, z: 0 }];
  const play = (what: MoveDefinition | EndingDefinition, next: Director) => {
    if (what === shown && director.totalBeats > COUNT_IN) return false;
    shown = what;
    director = next;
    beat = COUNT_IN - 0.3;
    return true;
  };
  const previewEnding = (ending: EndingDefinition) => {
    if (!play(ending, new Director([], spot, { clip: getEndingClip(ending.id) }))) return;
    refill(about, [
      h('h2', {}, ending.name, h('span', { class: 'chip ending' }, 'Ending')),
      h('p', {}, ending.description),
      h('p', { class: 'preview-facts' }, 'Hit on the last chord and held. It does not use up a move or score points.'),
    ]);
  };
  const preview = (move: MoveDefinition) => {
    if (!play(move, new Director([{ clip: getClip(move.id) }], spot))) return;
    refill(about, [
      h('h2', {}, move.name, h('span', { class: `chip ${move.type}` }, TYPE_NAMES[move.type].slice(0, -1))),
      h('p', {}, move.description),
      h('p', { class: 'preview-facts' }, `Difficulty ${move.difficulty} of 10. Worth up to ${movePoints(move.difficulty) * STUDENTS.length} points.`),
      h(
        'dl',
        { class: 'chances', 'aria-label': 'Chance of a clean go' },
        h('div', { class: 'chances-head' }, h('dt', {}, 'Chance of a clean go')),
        STUDENTS.map((s, i) => {
          const clean = outcomeChances(skillLevel(app.state.students[i].xp[skillFor(move.type)]), move.difficulty).clean;
          return h('div', {}, h('dt', {}, s.name), h('dd', {}, `${Math.round(clean * 100)}%`));
        }),
      ),
    ]);
  };

  const change = (routine: string[], message: string, focusKey?: string) => {
    app.update({ ...app.state, routine });
    announce(message);
    drawRoutine(focusKey);
    drawFull();
  };
  const add = (move: MoveDefinition, at?: number) => {
    preview(move);
    if (app.state.routine.length >= MAX_ROUTINE) return announce(`The routine is full. ${MAX_ROUTINE} moves is the limit.`);
    const place = at ?? app.state.routine.length;
    change(addMove(app.state.routine, move.id, place), `${move.name} added as move ${place + 1} of ${app.state.routine.length + 1}.`);
  };
  const remove = (index: number) => {
    const name = getMove(app.state.routine[index]).name;
    const next = removeMove(app.state.routine, index);
    const focus = next.length ? `remove-${Math.min(index, next.length - 1)}` : undefined;
    change(next, `${name} removed.`, focus);
  };
  const shift = (from: number, to: number, focus: 'earlier' | 'later' | 'slot') => {
    if (to < 0 || to >= app.state.routine.length || from === to) return;
    const name = getMove(app.state.routine[from]).name;
    change(reorderMove(app.state.routine, from, to), `${name} is now move ${to + 1}.`, `${focus}-${to}`);
  };

  // Dropping on a slot inserts there; dropping on an empty slot adds to the end.
  const drop = (index: number) => {
    if (!drag) return;
    if (drag.kind === 'move') add(getMove(drag.id), Math.min(index, app.state.routine.length));
    else shift(drag.index, Math.min(index, app.state.routine.length - 1), 'slot');
    drag = null;
  };
  const target = (index: number) => ({
    dragover: (e: DragEvent) => {
      if (!drag) return;
      e.preventDefault();
      (e.currentTarget as HTMLElement).classList.add('over');
    },
    dragleave: (e: DragEvent) => (e.currentTarget as HTMLElement).classList.remove('over'),
    drop: (e: DragEvent) => {
      e.preventDefault();
      (e.currentTarget as HTMLElement).classList.remove('over');
      drop(index);
    },
  });
  const startDrag = (e: DragEvent, what: Drag, name: string) => {
    drag = what;
    e.dataTransfer?.setData('text/plain', name);
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copyMove';
  };
  const endDrag = () => (drag = null);

  const choose = (ending: EndingDefinition) => {
    previewEnding(ending);
    if (app.state.ending !== ending.id) {
      app.update({ ...app.state, ending: ending.id });
      announce(`${ending.name} is now the ending.`);
    }
    drawEndings();
    drawRoutine();
  };
  const endings = h('div', { class: 'ending-choices' });
  const drawEndings = () =>
    refill(
      endings,
      ENDINGS.map((e) =>
        h(
          'button',
          {
            class: 'ending-choice',
            'data-key': `ending-${e.id}`,
            'data-ending': e.id,
            'aria-pressed': String(app.state.ending === e.id),
            on: { click: () => choose(e), mouseenter: () => previewEnding(e), focus: () => previewEnding(e) },
          },
          e.name,
        ),
      ),
    );

  const library = h(
    'div',
    { class: 'library' },
    MOVE_TYPES.map((type) =>
      h(
        'section',
        { class: `move-group ${type}`, 'aria-labelledby': `group-${type}` },
        h('h2', { id: `group-${type}` }, TYPE_NAMES[type]),
        h('p', {}, TYPE_NOTES[type]),
        h('ul', {}, MOVES.filter((m) => m.type === type).map(moveRow)),
      ),
    ),
    h(
      'section',
      { class: 'endings ending', 'aria-labelledby': 'group-ending' },
      h('div', {}, h('h2', { id: 'group-ending' }, 'Ending'), h('p', {}, 'The pose everyone hits on the last chord')),
      endings,
    ),
  );

  function moveRow(move: MoveDefinition): HTMLElement {
    return h(
      'li',
      {},
      h(
        'button',
        {
          class: 'move',
          draggable: 'true',
          'data-move': move.id,
          'aria-label': `Add ${move.name}, difficulty ${move.difficulty} of 10`,
          on: {
            click: () => add(move),
            mouseenter: () => preview(move),
            focus: () => preview(move),
            dragstart: (e) => startDrag(e, { kind: 'move', id: move.id }, move.name),
            dragend: endDrag,
          },
        },
        h('span', { class: 'move-name' }, move.name),
        difficulty(move.difficulty),
        h('span', { class: 'move-add', 'aria-hidden': 'true' }, '+'),
      ),
    );
  }

  const drawFull = () => library.classList.toggle('full', app.state.routine.length >= MAX_ROUTINE);

  const saved = savedRoutinesDialog(app, () => {
    drawRoutine('saved');
    drawFull();
    drawEndings();
  });
  const save = () => {
    const { routineName } = app.state;
    if (routineName === null) return saved.open('name');
    app.update(saveRoutine(app.state, routineName));
    announce(`${routineName} saved.`);
    drawRoutine('saved');
  };
  let clearing = false;
  const clear = (sure = false) => {
    clearing = !sure && hasUnsavedWork(app.state);
    if (clearing) return drawRoutine('keep');
    // Forget the name too, so the next routine cannot be saved over this one by mistake.
    app.update({ ...app.state, routine: [], routineName: null });
    announce('Routine cleared.');
    drawRoutine('saved');
    drawFull();
  };

  /** Always last, after the eight move slots. */
  const endingSlot = () => {
    const ending = getEnding(app.state.ending);
    return h(
      'li',
      { class: 'slot ending' },
      h('span', { class: 'slot-number' }, 'Ending'),
      h(
        'button',
        {
          class: 'slot-name',
          'data-key': 'slot-ending',
          'aria-label': `Ending: ${ending.name}. Press to change it.`,
          on: {
            focus: () => previewEnding(ending),
            click: () => {
              endings.scrollIntoView({ block: 'center' });
              endings.querySelector<HTMLElement>(`[data-ending="${ending.id}"]`)?.focus();
            },
          },
        },
        ending.name,
      ),
    );
  };

  const drawRoutine = (focusKey?: string) => {
    if (focusKey !== 'keep') clearing = false;
    const { routine, students, routineName, savedRoutines } = app.state;
    const unsaved = routine.length > 0 && isChanged(app.state);
    refill(
      slots,
      [...Array.from({ length: MAX_ROUTINE }, (_, i) => {
        const id = routine[i];
        if (!id) return h('li', { class: 'slot empty', on: target(i) }, h('span', { class: 'slot-number' }, i + 1), i === routine.length ? h('span', { class: 'slot-hint' }, 'Add a move') : null);
        const move = getMove(id);
        return h(
          'li',
          { class: `slot ${move.type}`, draggable: 'true', on: { ...target(i), dragstart: (e: DragEvent) => startDrag(e, { kind: 'slot', index: i }, move.name), dragend: endDrag, mouseenter: () => preview(move) } },
          h('span', { class: 'slot-number' }, i + 1),
          h(
            'button',
            {
              class: 'slot-name',
              'data-key': `slot-${i}`,
              'aria-label': `${move.name}, move ${i + 1}. Use the left and right arrow keys to reorder, or Delete to remove.`,
              on: {
                click: () => preview(move),
                focus: () => preview(move),
                keydown: (e: KeyboardEvent) => {
                  if (e.key === 'ArrowLeft') shift(i, i - 1, 'slot');
                  else if (e.key === 'ArrowRight') shift(i, i + 1, 'slot');
                  else if (e.key === 'Delete' || e.key === 'Backspace') remove(i);
                  else return;
                  e.preventDefault();
                },
              },
            },
            move.name,
          ),
          h(
            'span',
            { class: 'slot-tools' },
            h('button', { 'data-key': `earlier-${i}`, 'aria-label': `Move ${move.name} earlier`, title: 'Earlier', 'aria-disabled': i === 0 ? 'true' : undefined, on: { click: () => shift(i, i - 1, 'earlier') } }, '←'),
            h('button', { 'data-key': `later-${i}`, 'aria-label': `Move ${move.name} later`, title: 'Later', 'aria-disabled': i === routine.length - 1 ? 'true' : undefined, on: { click: () => shift(i, i + 1, 'later') } }, '→'),
            h('button', { 'data-key': `remove-${i}`, 'aria-label': `Remove ${move.name}`, title: 'Remove', on: { click: () => remove(i) } }, '✕'),
          ),
        );
      }), endingSlot()],
      focusKey,
    );
    const moves = routine.map(getMove);
    const repeats = routine.length - new Set(routine).size;
    refill(summary, [
      h(
        'div',
        {},
        h('h1', {}, routineName ?? 'New routine', unsaved && h('span', { class: 'unsaved' }, routineName === null ? 'Not saved' : 'Unsaved changes')),
        h(
          'div',
          { class: 'save-tools' },
          h('button', { class: 'quiet', 'data-key': 'save', disabled: !unsaved, on: { click: save } }, 'Save'),
          routineName !== null && routine.length > 0 && h('button', { class: 'quiet', 'data-key': 'save-as', on: { click: () => saved.open('name') } }, 'Save as'),
          h('button', { class: 'quiet', 'data-key': 'saved', 'aria-haspopup': 'dialog', on: { click: () => saved.open('list') } }, savedRoutines.length ? `Saved routines (${savedRoutines.length})` : 'Saved routines'),
        ),
        h(
          'p',
          {},
          routine.length
            ? [`${routine.length} of ${MAX_ROUTINE} moves. Your team would score about `, h('b', {}, points(likelyScore(moves, students))), repeats ? '. Repeated moves score less.' : '.']
            : `Pick up to ${MAX_ROUTINE} moves from the lists above. Everyone dances them together, in this order.`,
        ),
      ),
      h(
        'div',
        { class: 'actions' },
        clearing
          ? [h('span', { role: 'status' }, 'This routine is not saved.'), h('button', { class: 'quiet', 'data-key': 'keep', on: { click: () => drawRoutine('clear') } }, 'Keep it'), h('button', { class: 'quiet', 'data-key': 'clear-sure', on: { click: () => clear(true) } }, 'Clear anyway')]
          : routine.length > 0 && h('button', { class: 'quiet', 'data-key': 'clear', on: { click: () => clear() } }, 'Clear'),
        h('button', { class: 'secondary', 'data-key': 'rehearse', disabled: !routine.length, on: { click: () => app.rehearse() } }, 'Rehearse'),
        h('button', { class: 'primary', 'data-key': 'compete', disabled: !routine.length, on: { click: () => app.show('competitions') } }, 'Choose a competition'),
      ),
    ]);
  };

  drawRoutine();
  drawFull();
  drawEndings();
  preview(getMove(app.state.routine.at(-1) ?? 'pirouette'));

  return {
    element: h(
      'main',
      { class: 'choreography' },
      h('div', { class: 'choreography-top' }, library, h('aside', { class: 'preview', 'aria-label': 'Move preview' }, view, about)),
      h('section', { class: 'routine', 'aria-label': 'Routine' }, summary, slots),
      saved.element,
    ),
    start() {
      app.stage.mount(view);
      app.stage.setPlace('studio');
      app.stage.setCast([STUDENTS[2]]);
      const placement = newPlacement();
      app.animate((seconds) => {
        beat += seconds * BEATS_PER_SECOND;
        if (beat > director.totalBeats + 0.5) beat = COUNT_IN - 0.4;
        const at = Math.min(beat, director.totalBeats - 0.001);
        app.stage.place(0, director.place(0, at, placement));
        app.stage.render({ x: director.centreAt(at), y: 1.12, width: 2.5, height: 2.75, from: 1.45 });
      });
    },
  };
}

function difficulty(value: number): HTMLElement {
  return h('span', { class: 'difficulty', title: `Difficulty ${value} of 10`, 'aria-hidden': 'true' }, h('span', { class: 'difficulty-bar' }, h('i', { style: `width:${value * 10}%` })), h('b', {}, value));
}

