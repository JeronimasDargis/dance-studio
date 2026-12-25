import type { PerformanceResult } from '../core/scoring';
import { timingGrade } from '../core/timing';
import { activeGroup } from '../core/groups';
import type { Student } from '../core/types';
import { getProfile } from '../data/students';
import { getEnding, getEndingClip } from '../data/endings';
import { getClip, getMove } from '../data/moves';
import { COUNT_IN, Director, newPlacement } from '../dance/director';
import { formation, reach } from '../dance/formation';
import { player, type Tune } from '../music/player';
import { arrange } from '../music/score';
import { getTrack } from '../music/tracks';
import type { Backdrop } from '../stage/scenery';
import type { App, Screen } from './app';
import { announce, h, points } from './dom';
import { listNames } from './knowing';
import { CONFUSED_MARK, CONFUSED_NAME, OUTCOME_MARKS, OUTCOME_NAMES } from './labels';
import { PACKED, roomDepth } from './room';
import { muteButton, volumeSlider } from './sound';
import { stackLabels } from './stacking';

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

/** How long a mistake's label stays above a dancer's head. */
const TAG_BEATS = 1.9;

export function performanceScreen(app: App, show: Show): Screen {
  const { result } = show;
  // The results list dancers in the order they joined. From here on everything goes by where they stand,
  // so neighbours tip opposite ways when they fall, whoever they are.
  const { lineUp } = activeGroup(app.state);
  const places = lineUp.flatMap((id, place) => (show.cast.some((s) => s.id === id) ? [place] : []));
  const order = places.map((place) => show.cast.findIndex((s) => s.id === lineUp[place]));
  const placed = <T>(list: readonly T[]) => order.map((i) => list[i]);
  const team = placed(show.cast.map((s) => getProfile(s.id)));
  const moves = result.moves.map((m) => ({ ...m, outcomes: placed(m.outcomes), timing: placed(m.timing), confused: placed(m.confused) }));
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

  const tags = team.map(() => h('span', { class: 'mistake-tag', hidden: true }));
  /** The front of the stage first. */
  const frontFirst = team.map((_, i) => i).sort((a, b) => spots[b].z - spots[a].z);
  /** How far each label is raised to clear the others, or null while it is hidden. */
  const raised: (number | null)[] = team.map(() => null);
  const score = h('output', { class: 'score-number' }, '0');
  const gain = h('span', { class: 'score-gain', 'aria-hidden': 'true' });
  // One dot per dancer in the colours of their hair and face, left of the line when early and right of it when late.
  const dots = team.map((s, i) => h('i', { hidden: true, style: `background:linear-gradient(${s.look.hair} 42%,${s.look.skin} 42%);top:${(-0.1 + (0.98 * i) / Math.max(1, team.length - 1)).toFixed(2)}rem` }));
  const inTime = h('span', { class: 'meter-note' }, ' ');
  const meter = h('div', { class: 'meter', 'aria-hidden': 'true' }, h('span', { class: 'meter-ends' }, h('span', {}, 'Early'), h('span', {}, 'Late')), h('div', { class: 'meter-line' }, dots), inTime);
  const current = h('p', { class: 'now-move', 'aria-live': 'polite' }, 'Get ready');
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
    h('div', { class: 'show-title' }, h('h1', {}, show.title), h('p', {}, h('b', {}, activeGroup(app.state).name), !show.backdrop && ['. ', h('span', { class: 'hint' }, 'Dance it to the end and everyone here will know it. '), absent.length > 0 && `${listNames(absent)} ${absent.length === 1 ? 'is' : 'are'} away.`])),
    h('div', { class: 'score' }, h('span', { class: 'score-label' }, 'Score'), score, gain, meter),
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
      let endingShown = false;
      const showTiming = (timing: readonly number[], confused: readonly boolean[]) => {
        dots.forEach((dot, i) => {
          dot.hidden = false;
          dot.style.left = `${Math.min(100, 50 + timing[i] * 100)}%`;
        });
        const on = timing.filter((t) => timingGrade(t) === 'on').length;
        const lost = confused.filter(Boolean).length;
        inTime.textContent = lost === timing.length ? `${lost} of ${lost} confused` : lost ? `${on} on the beat, ${lost} confused` : `${on} of ${timing.length} on the beat`;
      };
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
          const { total: points, timing, confused } = moves[scored];
          showTiming(timing, confused);
          total += points;
          score.textContent = total.toLocaleString('en-GB');
          gain.textContent = `+${points}`;
          if (!calm) gain.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none', offset: 0.2 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: 1300, fill: 'forwards' });
          scored++;
        }
        if (!endingShown && now >= director.endingJudged) {
          endingShown = true;
          showTiming(endingTiming, endingConfused);
        }

        spots.forEach((_, i) => app.stage.place(i, director.place(i, Math.max(0, now), placement)));
        const centre = director.centreAt(now) * 0.9;
        // Reduced motion: hold the camera still and stand further back instead.
        camera = calm ? 0 : camera + (centre - camera) * Math.min(1, seconds * 3);
        // Upright screens are short of width, so a crowd gets less of the empty stage beside it and is seen from higher up.
        const upright = packed && view.clientWidth < view.clientHeight;
        const across = upright ? 2 * reach(everySpot) + 3 : width;
        app.stage.render({ x: camera, y: 1.22, width: calm ? across + 1.4 : across, height: packed ? 5.4 : 4.4, from: packed ? 5 : crowded ? 3.3 : 1.75, tilt: upright ? 0.42 : packed ? 0.3 : 0 });

        // A whole group can be confused at once, which is too many long labels for a phone.
        const short = crowded || (team.length > 1 && innerWidth < 640);
        const latest = director.segments.findLastIndex((_, i) => now >= director.cruxBeat(i) - 0.5);
        tags.forEach((tag, i) => {
          // Each label appears when that dancer's own mistake happens, early or late.
          const since = latest < 0 ? -1 : director.ownBeat(i, now) - director.cruxBeat(latest);
          const outcome = since >= 0 && since < TAG_BEATS ? moves[latest].outcomes[i] : 'clean';
          // Until a mistake shows, say when someone is lost, from the moment they stop to look round.
          const lost = outcome === 'clean' && director.isConfused(i, now);
          tag.hidden = outcome === 'clean' && !lost;
          if (tag.hidden) return;
          tag.className = `mistake-tag ${lost ? 'confused' : outcome}`;
          tag.textContent = (lost ? short : crowded) ? `${team[i].name} ${lost ? CONFUSED_MARK : OUTCOME_MARKS[outcome]}` : `${team[i].name}: ${(lost ? CONFUSED_NAME : OUTCOME_NAMES[outcome]).toLowerCase()}`;
        });
        const showing = frontFirst.filter((i) => !tags[i].hidden);
        const boxes = showing.map((i) => ({ ...app.stage.headOnScreen(i), width: tags[i].offsetWidth, height: tags[i].offsetHeight }));
        const lifts = stackLabels(boxes);
        raised.forEach((_, i) => tags[i].hidden && (raised[i] = null));
        showing.forEach((i, k) => {
          // Glide to a new height rather than jump, except when the label has only just appeared.
          const from = raised[i] ?? lifts[k];
          const lift = (raised[i] = from + (lifts[k] - from) * Math.min(1, seconds * 14));
          tags[i].style.transform = `translate(${boxes[k].x.toFixed(1)}px, ${(boxes[k].y - lift).toFixed(1)}px) translate(-50%, -100%)`;
        });

        if (now >= director.totalBeats - 0.4) {
          // Let the last chord ring on over the results.
          fade = 1.8;
          announce(`Finished with ${points(result.score)} points.`);
          finish(true);
        }
      });
    },
    stop() {
      document.removeEventListener('visibilitychange', onVisibility);
      tune?.stop(fade);
    },
  };
}
