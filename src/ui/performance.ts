import { slipped } from '../core/notes';
import type { PerformanceResult } from '../core/scoring';
import { activeGroup } from '../core/groups';
import type { Student } from '../core/types';
import { getProfile } from '../data/students';
import { getEnding, getEndingClip } from '../data/endings';
import { getClip, getMove } from '../data/moves';
import { COUNT_IN, Director, newPlacement } from '../dance/director';
import { formation, reach } from '../dance/formation';
import { smooth } from '../dance/pose';
import { player, type Tune } from '../music/player';
import { arrange } from '../music/score';
import { getTrack } from '../music/tracks';
import type { Backdrop } from '../stage/scenery';
import type { App, Screen } from './app';
import { announce, h, points } from './dom';
import { listNames } from './knowing';
import { narrate } from './narrate';
import { PACKED, roomDepth } from './room';
import { muteButton, volumeSlider } from './sound';

export interface Show {
  title: string;
  /** The theatre's lighting, or null for a rehearsal in the studio. */
  backdrop: Backdrop | null;
  /** Everyone dancing, in the order they joined the studio. The rest of the group's places stay empty. */
  cast: readonly Student[];
  result: PerformanceResult;
  /** The pose the routine finishes on. */
  ending: string;
  /** The music it is danced to. */
  track: string;
  /** `finished` is false if the player stopped it before the end. */
  onEnd(finished: boolean): void;
}

/** How long the floor stays lit under someone who slips. */
const RING_BEATS = 1.9;

export function performanceScreen(app: App, show: Show): Screen {
  const { result } = show;
  // The results list dancers in the order they joined. From here on everything goes by where they stand,
  // so neighbours tip opposite ways when they fall, whoever they are.
  const { lineUp } = activeGroup(app.state);
  const places = lineUp.flatMap((id, place) => (show.cast.some((s) => s.id === id) ? [place] : []));
  const order = places.map((place) => show.cast.findIndex((s) => s.id === lineUp[place]));
  const placed = <T>(list: readonly T[]) => order.map((i) => list[i]);
  const team = placed(show.cast.map((s) => getProfile(s.id)));
  const moves = result.moves.map((m, at) => ({ ...m, outcomes: placed(m.outcomes), timing: placed(m.timing), confused: placed(m.confused), slipped: placed(show.cast.map((_, i) => slipped(result, at, i))) }));
  const endingTiming = placed(result.endingTiming);
  const endingConfused = placed(result.endingConfused);
  const everySpot = formation(lineUp.length);
  const spots = places.map((place) => everySpot[place]);
  const absent = lineUp.filter((_, place) => !places.includes(place)).map((id) => getProfile(id).name);
  /** Extra room this team needs on each side, compared with four dancers. */
  const wider = reach(everySpot) - reach(formation(4));
  const crowded = lineUp.length > 6;
  const packed = lineUp.length >= PACKED;
  // The front of three rows is nearer the camera, so it needs a little more.
  const width = Math.max(6.4, 9.2 + wider * 2 + (crowded ? 1.4 : 0));
  const ending = getEnding(show.ending);
  const track = getTrack(show.track);
  const director = new Director(
    moves.map((m) => ({ clip: getClip(m.moveId), outcomes: m.outcomes, timing: m.timing, confused: m.confused })),
    spots,
    { clip: getEndingClip(ending.id), timing: endingTiming, confused: endingConfused },
    result.seed,
  );
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Names lie on the floor at each dancer's feet, clear of the dancing. Nothing written says how anyone is doing.
  const tags = team.map((s) => h('span', { class: 'floor-name' }, s.name));
  // In a rehearsal the score waits until the notes are finished, because a dip in it would give a mistake away.
  const scoring = show.backdrop !== null;
  const score = h('output', { class: 'score-number' }, '0');
  const gain = h('span', { class: 'score-gain', 'aria-hidden': 'true' });
  /** Says what can be seen, as it happens, to anyone who cannot see it. It is not kept. */
  const spoken = h('p', { class: 'sr-only', 'aria-live': 'polite' });
  const current = h('p', { class: 'now-move' }, 'Get ready');
  const count = h('div', { class: 'count', 'aria-hidden': 'true' }, [1, 2, 3, 4].map((n) => h('i', {}, n)));
  const steps = h('ol', { class: 'set-list', 'aria-label': 'Routine' }, [...result.moves.map((m) => h('li', { class: m.type }, getMove(m.moveId).name)), h('li', { class: 'ending' }, ending.name)]);

  let tune: Tune | undefined;
  let pausedByPlayer = false;
  const pause = h('button', {
    class: 'secondary pause',
    on: {
      click: () => {
        pausedByPlayer = !pausedByPlayer;
        pause.textContent = pausedByPlayer ? 'Carry on' : 'Pause';
        if (pausedByPlayer) tune?.pause();
        else tune?.resume();
      },
    },
  }, 'Pause');
  // Music and dance both stop while the tab is hidden, and carry on together afterwards.
  const onVisibility = () => {
    if (document.hidden) tune?.pause();
    else if (!pausedByPlayer) tune?.resume();
  };

  const view = h('div', { class: packed ? 'show-view packed' : 'show-view' }, tags);
  const element = h(
    'main',
    { class: `show ${show.backdrop ? 'theatre' : 'rehearsal'}` },
    view,
    h('div', { class: 'show-title' }, h('h1', {}, show.title), h('p', {}, h('b', {}, activeGroup(app.state).name), !show.backdrop && ['. ', h('span', { class: 'hint' }, 'Watch closely: you can write to each dancer afterwards. '), 'A ring on the floor means they slipped. ', absent.length > 0 && `${listNames(absent)} ${absent.length === 1 ? 'is' : 'are'} away.`])),
    spoken,
    scoring && h('div', { class: 'score' }, h('span', { class: 'score-label' }, 'Score'), score, gain),
    h(
      'div',
      { class: 'show-foot' },
      h('div', { class: 'now' }, current, count),
      steps,
      h(
        'div',
        { class: 'actions' },
        volumeSlider(),
        muteButton(),
        pause,
        h('button', { class: 'secondary', on: { click: () => finish(false) } }, show.backdrop ? 'Skip to results' : 'Stop early'),
      ),
    ),
  );

  let ended = false;
  let fade = 0.15;
  const finish = (danced: boolean) => {
    if (ended) return;
    ended = true;
    show.onEnd(danced);
  };

  return {
    element,
    start() {
      app.stage.mount(view);
      app.stage.setPlace(show.backdrop ?? 'studio');
      app.stage.setCast(team);
      // Three or four rows deep need the studio wall further back.
      app.stage.setRoom(Math.max(0, wider), roomDepth(lineUp.length));
      const placement = newPlacement();
      // Start in either half of the tune, so it is not the same eight bars every time.
      const startBar = result.score % 2 ? track.bars / 2 : 0;
      tune = player.play(track, arrange(track, COUNT_IN, director.endStart, startBar));
      document.addEventListener('visibilitychange', onVisibility);
      let lastBeat = -1;
      let lastMove = -2;
      let scored = 0;
      let total = 0;
      let camera = 0;

      app.animate((seconds) => {
        if (ended) return;
        const now = tune!.advance(seconds);
        const whole = Math.floor(now);
        if (whole !== lastBeat) {
          lastBeat = whole;
          [...count.children].forEach((dot, i) => dot.classList.toggle('on', i === whole % 4));
        }

        const move = director.moveAt(now);
        if (move !== lastMove) {
          lastMove = move;
          const finishing = now >= director.endStart;
          current.textContent = move >= 0 ? getMove(result.moves[move].moveId).name : finishing ? ending.name : 'Get ready';
          [...steps.children].forEach((li, i) => {
            const at = finishing ? result.moves.length : move;
            li.classList.toggle('current', i === at);
            li.classList.toggle('done', i < at);
          });
          steps.children[finishing ? result.moves.length : Math.max(0, move)]?.scrollIntoView({ block: 'nearest', inline: 'center' });
        }

        while (scored < result.moves.length && now >= director.judgedBeat(scored)) {
          const { total: points } = moves[scored];
          spoken.textContent = narrate(result, scored, show.cast.map((s) => getProfile(s.id).name));
          total += points;
          score.textContent = total.toLocaleString('en-GB');
          gain.textContent = `+${points}`;
          if (!calm) gain.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none', offset: 0.2 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: 1300, fill: 'forwards' });
          scored++;
        }
        spots.forEach((_, i) => app.stage.place(i, director.place(i, Math.max(0, now), placement)));
        const centre = director.centreAt(now) * 0.9;
        // Reduced motion: hold the camera still and stand further back instead.
        camera = calm ? 0 : camera + (centre - camera) * Math.min(1, seconds * 3);
        // Upright screens are short of width, so a crowd gets less of the empty stage beside it and is seen from higher up.
        const upright = packed && view.clientWidth < view.clientHeight;
        const across = upright ? 2 * reach(everySpot) + 3 : width;
        app.stage.render({ x: camera, y: 1.22, width: calm ? across + 1.4 : across, height: packed ? 5.4 : 4.4, from: packed ? 5 : crowded ? 3.3 : 1.75, tilt: upright ? 0.42 : packed ? 0.3 : 0 });

        const latest = director.segments.findLastIndex((_, i) => now >= director.cruxBeat(i) - 0.5);
        tags.forEach((tag, i) => {
          // It lights when that dancer's own mistake happens, early or late.
          const since = latest < 0 ? -1 : director.ownBeat(i, now) - director.cruxBeat(latest);
          const lit = latest >= 0 && moves[latest].slipped[i] ? smooth(since / 0.2) * (1 - smooth((since - RING_BEATS + 0.6) / 0.6)) : 0;
          app.stage.light(i, lit);
          const { x, y } = app.stage.feetOnScreen(i);
          tag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, 7px)`;
        });

        if (now >= director.totalBeats - 0.4) {
          // Let the last chord ring on over the results.
          fade = 1.8;
          announce(scoring ? `Finished with ${points(result.score)} points.` : 'The rehearsal is over.');
          finish(true);
        }
      });
    },
    stop() {
      document.removeEventListener('visibilitychange', onVisibility);
      tune?.stop(fade);
      team.forEach((_, i) => app.stage.light(i, 0));
    },
  };
}
