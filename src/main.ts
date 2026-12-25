import '@fontsource-variable/bricolage-grotesque';
import './ui/style.css';
import { finishRehearsal, openRegister, unmarked, whoIsHere, wrongMarks } from './core/attendance';
import { activeGroup, dancersIn } from './core/groups';
import { danceOf, groupKnowledge, knowledgeOf } from './core/knowledge';
import { isUnlocked, settleCompetition, type GameState } from './core/progression';
import { mischiefFor } from './core/mischief';
import { finishNotes, openNotes, rehearsalResult, rehearsalSeed } from './core/notes';
import { mixSeed } from './core/rng';
import { newGame, parseSave, SAVE_KEY, serialise } from './core/save';
import { judgePerformance } from './core/scoring';
import { COMPETITIONS } from './data/competitions';
import { ENDING_IDS } from './data/endings';
import { getMove, MOVE_KINDS } from './data/moves';
import { player } from './music/player';
import { TRACK_IDS } from './music/tracks';
import { Stage } from './stage/stage';
import type { App, Screen, ScreenName } from './ui/app';
import { choreographyScreen } from './ui/choreography';
import { competitionsScreen } from './ui/competitions';
import { announce, h, money } from './ui/dom';
import { notesScreen } from './ui/notes';
import { performanceScreen } from './ui/performance';
import { registerScreen } from './ui/register';
import { resultsScreen, reviewScreen, stoppedScreen } from './ui/results';
import { muteButton } from './ui/sound';
import { studioScreen } from './ui/studio';

const root = document.getElementById('app')!;
const freshSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

let state = load() ?? newGame(freshSeed());
let stage: Stage;
try {
  stage = new Stage();
} catch (error) {
  root.append(h('main', { class: 'broken' }, h('h1', {}, 'Dance Studio needs 3D graphics'), h('p', {}, 'Your browser could not start WebGL. Try turning on hardware acceleration, or use another browser.')));
  throw error;
}

function load(): GameState | null {
  try {
    return parseSave(localStorage.getItem(SAVE_KEY), MOVE_KINDS, ENDING_IDS, TRACK_IDS);
  } catch {
    return null;
  }
}

let saveFailed = false;
function save(): void {
  try {
    localStorage.setItem(SAVE_KEY, serialise(state));
    saveFailed = false;
  } catch {
    saveFailed = true;
  }
}

let frame: ((seconds: number) => void) | null = null;
let last = 0;
function loop(time: number): void {
  // Long gaps, such as a hidden tab, pause the dance rather than skipping it.
  const seconds = Math.min(0.1, (time - last) / 1000);
  last = time;
  frame?.(seconds);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
stage.onResize = () => frame?.(0);

const purse = h('span', { class: 'purse' });
const drawPurse = () => {
  purse.replaceChildren(h('span', { class: 'sr-only' }, 'Money: '), money(state.money));
  purse.title = saveFailed ? 'Your browser is not letting the game save' : 'Studio money';
};

const TABS: readonly [ScreenName, string][] = [
  ['studio', 'Studio'],
  ['choreography', 'Choreography'],
  ['competitions', 'Competitions'],
];

const app: App = {
  get state() {
    return state;
  },
  update(next) {
    state = next;
    save();
    drawPurse();
  },
  stage,
  animate: (next) => (frame = next),
  show(name) {
    const make = { studio: studioScreen, choreography: choreographyScreen, competitions: competitionsScreen }[name];
    open(make(app), name);
  },
  rehearse() {
    if (!activeGroup(state).routine.length || !dancersIn(state).length) return;
    if (state.openNotes) return app.notes('Finish these notes first, with or without writing any. Then you can rehearse again.');
    app.update(openRegister(state));
    open(registerScreen(app), 'choreography');
  },
  startRehearsal() {
    if (!state.register || state.openNotes || unmarked(state).length || wrongMarks(state).length) return;
    const group = activeGroup(state);
    const { routine, ending, track } = group;
    const cast = whoIsHere(state);
    const n = state.rehearsalsDanced + 1;
    app.update({ ...state, rehearsalsDanced: n });
    // Separate dice from competitions, so a rehearsal never gives the real result away.
    const knowledge = knowledgeOf(state, danceOf(group), cast);
    const result = judgePerformance(routine.map(getMove), cast, rehearsalSeed(state, n), knowledge);
    perform({
      title: 'Rehearsal',
      backdrop: null,
      cast,
      result,
      ending,
      track,
      mischief: mischiefFor(state, cast.map((s) => s.id), routine.length),
      onEnd: (finished, missed) => {
        // Stopping early teaches nobody, and the register waits for them to try again.
        if (!finished) return open(stoppedScreen(app));
        app.update(finishRehearsal(openNotes(state, n, cast, knowledge, missed), missed));
        app.notes();
      },
    });
  },
  notes(held) {
    if (state.openNotes) open(notesScreen(app, held), 'notes');
  },
  finishNotes() {
    const notes = state.openNotes;
    if (!notes) return;
    const result = rehearsalResult(state, notes, getMove);
    const { state: after, given } = finishNotes(state, result);
    app.update(after);
    const raised = Object.values(given).flatMap((note) => note.improvements).filter((i) => i.result === 'level').length;
    announce(raised ? `Notes finished. ${raised} ${raised === 1 ? 'level' : 'levels'} gained.` : 'Notes finished.');
    open(reviewScreen(app, result, { notes, given }));
  },
  compete(index) {
    if (state.openNotes) return app.notes('Finish these notes first, with or without writing any. Then you can compete.');
    const venue = COMPETITIONS[index];
    const { routine, ending, track } = activeGroup(state);
    const dancers = dancersIn(state);
    if (!isUnlocked(state, COMPETITIONS, index) || state.money < venue.entryFee || !dancers.length) return;
    const result = judgePerformance(routine.map(getMove), dancers, mixSeed(state.seed, 2, state.competitionsDanced + 1), groupKnowledge(state));
    perform({
      title: venue.name,
      backdrop: venue.backdrop,
      cast: dancers,
      result,
      ending,
      track,
      onEnd: () => {
        const before = state;
        const { state: after, reward } = settleCompetition(before, venue, result);
        app.update(after);
        open(resultsScreen(app, result, dancers, { venue, reward, before }));
      },
    });
  },
};

function perform(show: Parameters<typeof performanceScreen>[1]): void {
  player.wake();
  open(performanceScreen(app, show), 'show');
}

let current: Screen | null = null;
function open(screen: Screen, name?: ScreenName | 'show' | 'notes'): void {
  frame = null;
  current?.stop?.();
  current = screen;
  const header =
    name !== 'show' &&
    h(
      'header',
      { class: 'top' },
      h('span', { class: 'brand' }, 'Dance Studio'),
      h(
        'nav',
        { 'aria-label': 'Main' },
        TABS.map(([tab, label]) => h('button', { 'aria-current': tab === name ? 'page' : undefined, on: { click: () => app.show(tab) } }, label)),
      ),
      h('button', { class: 'quiet restart', on: { click: restart } }, 'Start again'),
      muteButton(),
      purse,
    );
  const waiting =
    header &&
    name !== 'notes' &&
    state.openNotes &&
    h('p', { class: 'notes-waiting' }, `Your notes from the rehearsal with ${state.openNotes.groupName} are not finished. `, h('button', { class: 'link', on: { click: () => app.notes() } }, 'Carry on with them'));
  drawPurse();
  root.replaceChildren(...[header, waiting, screen.element].filter((el) => !!el));
  window.scrollTo(0, 0);
  screen.start?.();
  // Move focus to the new screen's heading so keyboard and screen reader users land in the right place.
  const heading = screen.element.querySelector<HTMLElement>('h1');
  if (heading && document.activeElement === document.body) {
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
}

function restart(): void {
  if (!window.confirm('Start again with a new studio? Your students, groups, money, medals and current routines will be lost. Routines you have saved will be kept.')) return;
  app.update({ ...newGame(freshSeed()), savedRoutines: state.savedRoutines });
  app.show('studio');
}

app.show('studio');
