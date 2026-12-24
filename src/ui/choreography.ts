import { activeGroup, changeWork, dancersIn } from '../core/groups';
import { groupKnowledge, knowsAll } from '../core/knowledge';
import { skillLevel } from '../core/progression';
import { addMove, hasRoom, OPEN_PLACES, placesUsed, removeMove, reorderMove, STEP_PLACES } from '../core/routine';
import { hasUnsavedWork, isChanged, saveRoutine } from '../core/savedRoutines';
import { likelyScore, movePoints, outcomeChances, teamScore } from '../core/scoring';
import { profiles } from '../core/team';
import { MOVE_TYPES, skillFor, type MoveType } from '../core/types';
import { ENDINGS, getEnding, getEndingClip, type EndingDefinition } from '../data/endings';
import { getClip, getMove, MOVES, typeOf, type MoveDefinition } from '../data/moves';
import { COUNT_IN, Director, newPlacement } from '../dance/director';
import { player, type Tune } from '../music/player';
import { arrange, beatsPerSecond, RESOLVE, type Track } from '../music/score';
import { getTrack, TRACKS } from '../music/tracks';
import type { App, Screen } from './app';
import { announce, h, points, refill } from './dom';
import { groupBar } from './groups';
import { whoKnows } from './knowing';
import { TYPE_NAMES, TYPE_NOTES } from './labels';
import { savedRoutinesDialog } from './savedRoutines';

/** Beats of a track played before its ending when the player listens to it. */
const PREVIEW_BEATS = 16;

/** What is being dragged: a move from the list, or a place in the routine. */
type Drag = { kind: 'move'; id: string } | { kind: 'slot'; index: number };

export function choreographyScreen(app: App): Screen {
  /** The group whose routine is being edited. */
  const now = () => activeGroup(app.state);
  let shown: MoveDefinition | EndingDefinition | null = null;
  let drag: Drag | null = null;

  let dancers = dancersIn(app.state);
  let team = profiles(dancers);
  const view = h('div', { class: 'preview-view' });
  const about = h('div', { class: 'preview-about' });
  const slots = h('ol', { class: 'slots', 'aria-label': 'Your routine, in order' });
  const summary = h('div', { class: 'routine-summary' });

  let director = new Director([]);
  let beat = 0;
  const spot = [{ x: 0, z: 0 }];
  /** True while the text under the dancer describes the music instead of the move. */
  let aboutMusic = false;
  const describeTrack = (track: Track, note = 'Style only. The music never changes the score.') => {
    aboutMusic = true;
    refill(about, [
      h('h2', {}, track.name, h('span', { class: 'chip timing' }, 'Music')),
      h('p', {}, track.description),
      h('p', { class: 'preview-facts' }, `${track.bpm} beats a minute. ${note}`),
    ]);
  };
  const play = (what: MoveDefinition | EndingDefinition, next: Director) => {
    if (what === shown && director.totalBeats > COUNT_IN && !aboutMusic) return false;
    aboutMusic = false;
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
      h('p', { class: 'preview-facts' }, `Difficulty ${move.difficulty} of 10.${team.length ? ` Worth up to ${teamScore(movePoints(move.difficulty) * team.length, team.length)} points.` : ''}`),
      team.length > 0 && h(
        'dl',
        { class: team.length > 4 ? 'chances many' : 'chances', 'aria-label': 'Chance of a clean go' },
        h('div', { class: 'chances-head' }, h('dt', {}, `Chance of a clean go: ${now().name}`)),
        team.map((s, i) => {
          const clean = outcomeChances(skillLevel(dancers[i].xp[skillFor(move.type)]), move.difficulty).clean;
          return h('div', {}, h('dt', {}, s.name), h('dd', {}, `${Math.round(clean * 100)}%`));
        }),
      ),
    ]);
  };

  const fits = (type: MoveType) => hasRoom(now().routine, type, typeOf);
  /** Why a type of move cannot be added, or null if it can. */
  const refusal = (type: MoveType) => {
    if (fits(type)) return null;
    return fits('step') ? `All ${OPEN_PLACES} places for any move are taken. Only steps fit now.` : 'The routine is full. Remove a move to make room.';
  };
  const change = (routine: string[], message: string, focusKey?: string) => {
    app.update(changeWork(app.state, { routine }));
    announce(message);
    drawRoutine(focusKey);
    drawFull();
  };
  const add = (move: MoveDefinition, at?: number) => {
    preview(move);
    const why = refusal(move.type);
    if (why) return announce(why);
    const place = at ?? now().routine.length;
    const next = addMove(now().routine, move.id, typeOf, place);
    const onlySteps = fits('turn') && !hasRoom(next, 'turn', typeOf) && hasRoom(next, 'step', typeOf);
    change(next, `${move.name} added as move ${place + 1} of ${next.length}.${onlySteps ? ' Only steps fit now.' : ''}`);
  };
  const remove = (index: number) => {
    const name = getMove(now().routine[index]).name;
    const next = removeMove(now().routine, index);
    const focus = next.length ? `remove-${Math.min(index, next.length - 1)}` : undefined;
    change(next, `${name} removed.`, focus);
  };
  const shift = (from: number, to: number, focus: 'earlier' | 'later' | 'slot') => {
    if (to < 0 || to >= now().routine.length || from === to) return;
    const name = getMove(now().routine[from]).name;
    change(reorderMove(now().routine, from, to), `${name} is now move ${to + 1}.`, `${focus}-${to}`);
  };

  // Dropping on a slot inserts there; dropping on an empty slot adds to the end.
  const drop = (index: number) => {
    if (!drag) return;
    if (drag.kind === 'move') add(getMove(drag.id), Math.min(index, now().routine.length));
    else shift(drag.index, Math.min(index, now().routine.length - 1), 'slot');
    drag = null;
  };
  const target = (index: number) => ({
    dragover: (e: DragEvent) => {
      if (!drag || (drag.kind === 'move' && !fits(typeOf(drag.id)))) return;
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
    if (now().ending !== ending.id) {
      app.update(changeWork(app.state, { ending: ending.id }));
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
            'aria-pressed': String(now().ending === e.id),
            on: { click: () => choose(e), mouseenter: () => previewEnding(e), focus: () => previewEnding(e) },
          },
          e.name,
        ),
      ),
    );

  const groups = MOVE_TYPES.map((type) => {
    const note = h('p', { id: `note-${type}` });
    const moves = MOVES.filter((m) => m.type === type).map(moveRow);
    const element = h('section', { class: `move-group ${type}`, 'aria-labelledby': `group-${type}` }, h('h2', { id: `group-${type}` }, TYPE_NAMES[type]), note, h('ul', {}, moves));
    return { type, note, element, buttons: moves.map((row) => row.querySelector('button')!) };
  });
  // A preview plays the first bars of a track and then its ending.
  let listening: Tune | undefined;
  let listenEnd = 0;
  const stopListening = () => {
    listening?.stop(0.4);
    listening = undefined;
    drawTracks();
  };
  const listen = () => {
    if (listening) return stopListening();
    const track = getTrack(now().track);
    if (player.muted) {
      announce('Music is muted. Unmute it to hear the track.');
      return describeTrack(track, 'Music is muted. Unmute it at the top to listen.');
    }
    describeTrack(track);
    player.wake();
    listening = player.play(track, arrange(track, 0, PREVIEW_BEATS));
    listenEnd = PREVIEW_BEATS + RESOLVE + 5;
    drawTracks();
  };
  const chooseTrack = (track: Track) => {
    const wasListening = listening !== undefined;
    describeTrack(track);
    if (now().track !== track.id) {
      if (wasListening) stopListening();
      app.update(changeWork(app.state, { track: track.id }));
      announce(`${track.name} is now the music. ${track.description}`);
      if (wasListening) listen();
    }
    drawTracks();
    drawRoutine();
  };
  const tracks = h('div', { class: 'track-choices' });
  const drawTracks = () =>
    refill(tracks, [
      TRACKS.map((t) => h('button', { class: 'ending-choice', 'data-key': `track-${t.id}`, 'data-track': t.id, title: t.description, 'aria-pressed': String(now().track === t.id), on: { click: () => chooseTrack(t) } }, t.name)),
      h('button', { class: 'listen', 'data-key': 'listen', on: { click: listen } }, listening ? 'Stop' : 'Listen'),
    ]);

  const library = h(
    'div',
    { class: 'library' },
    groups.map((g) => g.element),
    h(
      'div',
      { class: 'finishing' },
      h('section', { class: 'endings ending', 'aria-labelledby': 'group-ending' }, h('h2', { id: 'group-ending' }, 'Ending'), endings),
      h('section', { class: 'endings music', 'aria-labelledby': 'group-music' }, h('h2', { id: 'group-music' }, 'Music'), tracks),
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

  /** Shows which types of move still fit, and why the others do not. */
  const drawFull = () => {
    for (const { type, note, element, buttons } of groups) {
      const open = fits(type);
      element.classList.toggle('closed', !open);
      note.textContent = open ? TYPE_NOTES[type] : fits('step') ? 'No places left: only steps fit' : 'The routine is full';
      for (const button of buttons) {
        if (open) ['aria-disabled', 'aria-describedby'].forEach((name) => button.removeAttribute(name));
        else {
          button.setAttribute('aria-disabled', 'true');
          button.setAttribute('aria-describedby', note.id);
        }
      }
    }
  };

  const saved = savedRoutinesDialog(app, () => {
    drawRoutine('saved');
    drawFull();
    drawEndings();
    if (listening) stopListening();
    else drawTracks();
  });
  const save = () => {
    const { routineName } = now();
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
    app.update(changeWork(app.state, { routine: [], routineName: null }));
    announce('Routine cleared.');
    drawRoutine('saved');
    drawFull();
  };

  /** Always last, after the places for moves. */
  const endingSlot = () => {
    const ending = getEnding(now().ending);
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
    const { savedRoutines } = app.state;
    const { name, routine, routineName } = now();
    const unsaved = routine.length > 0 && isChanged(app.state);
    const used = placesUsed(routine, typeOf);
    const free = [...Array<string>(OPEN_PLACES - used.open).fill('Any move'), ...Array<string>(STEP_PLACES - used.step).fill('Steps only')];
    refill(
      slots,
      [...routine.map((id, i) => {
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
      }), ...free.map((label, n) => {
        const i = routine.length + n;
        return h('li', { class: `slot empty${label === 'Steps only' ? ' steps-only' : ''}`, on: target(i) }, h('span', { class: 'slot-number' }, i + 1), h('span', { class: 'slot-hint' }, label));
      }), endingSlot()],
      focusKey,
    );
    const moves = routine.map(getMove);
    const repeats = routine.length - new Set(routine).size;
    const knowledge = groupKnowledge(app.state);
    const knowing = knowledge.filter(knowsAll).length;
    const ready = knowing === dancers.length;
    refill(summary, [
      h(
        'div',
        {},
        h('span', { class: 'whose' }, name),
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
            ? [h('span', { class: 'places' }, 'Any move ', h('b', {}, `${used.open} of ${OPEN_PLACES}`)), h('span', { class: 'places steps-only' }, 'Steps only ', h('b', {}, `${used.step} of ${STEP_PLACES}`)), h('span', { class: 'likely' }, dancers.length ? [`${name} would score about `, h('b', {}, points(likelyScore(moves, dancers))), '. ', h('b', { class: ready ? 'ready' : 'not-ready', title: whoKnows(team.map((s) => s.name), knowledge) }, ready ? 'Everyone knows it.' : `${knowing} of ${dancers.length} ${dancers.length === 1 ? 'knows' : 'know'} it`)] : `Nobody is in ${name}.`), repeats ? ' Repeated moves score less.' : null]
            : `Pick up to ${OPEN_PLACES} moves of any kind, plus ${STEP_PLACES} more steps if you like. Steps can go anywhere in the order.`,
        ),
      ),
      h(
        'div',
        { class: 'actions' },
        clearing
          ? [h('span', { role: 'status' }, 'This routine is not saved.'), h('button', { class: 'quiet', 'data-key': 'keep', on: { click: () => drawRoutine('clear') } }, 'Keep it'), h('button', { class: 'quiet', 'data-key': 'clear-sure', on: { click: () => clear(true) } }, 'Clear anyway')]
          : routine.length > 0 && h('button', { class: 'quiet', 'data-key': 'clear', on: { click: () => clear() } }, 'Clear'),
        h('button', { class: 'secondary', 'data-key': 'rehearse', disabled: !routine.length || !dancers.length, on: { click: () => app.rehearse() } }, 'Rehearse'),
        h('button', { class: 'primary', 'data-key': 'compete', disabled: !routine.length, on: { click: () => app.show('competitions') } }, 'Choose a competition'),
      ),
    ]);
  };

  /** Shows the active group's routine, and how its dancers would do. */
  const drawAll = () => {
    dancers = dancersIn(app.state);
    team = profiles(dancers);
    drawRoutine();
    drawFull();
    drawEndings();
    drawTracks();
    shown = null;
    preview(getMove(now().routine.at(-1) ?? 'pirouette'));
  };
  // Someone from the group shows the moves, or anyone at all if it has nobody.
  const castPreview = () => {
    const cast = team.length ? team : profiles(app.state.students);
    app.stage.setCast([cast[Math.min(2, cast.length - 1)]]);
  };
  drawAll();
  const bar = groupBar(app, 'Routine for', () => {
    if (listening) stopListening();
    drawAll();
    castPreview();
  });

  return {
    element: h(
      'main',
      { class: 'choreography' },
      bar.element,
      h('div', { class: 'choreography-top' }, library, h('aside', { class: 'preview', 'aria-label': 'Move preview' }, view, about)),
      h('section', { class: 'routine', 'aria-label': 'Routine' }, summary, slots),
      saved.element,
    ),
    start() {
      app.stage.mount(view);
      app.stage.setPlace('studio');
      castPreview();
      app.stage.setRoom(0, 0);
      const placement = newPlacement();
      app.animate((seconds) => {
        if (listening && (listening.advance(seconds) > listenEnd || player.muted)) stopListening();
        beat += seconds * beatsPerSecond(getTrack(now().track));
        if (beat > director.totalBeats + 0.5) beat = COUNT_IN - 0.4;
        const at = Math.min(beat, director.totalBeats - 0.001);
        app.stage.place(0, director.place(0, at, placement));
        app.stage.render({ x: director.centreAt(at), y: 1.12, width: 2.5, height: 2.75, from: 1.45 });
      });
    },
    stop() {
      listening?.stop(0.4);
    },
  };
}

function difficulty(value: number): HTMLElement {
  return h('span', { class: 'difficulty', title: `Difficulty ${value} of 10`, 'aria-hidden': 'true' }, h('span', { class: 'difficulty-bar' }, h('i', { style: `width:${value * 10}%` })), h('b', {}, value));
}

