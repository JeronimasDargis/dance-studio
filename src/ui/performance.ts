import { mixSeed } from '../core/rng';
import { promise, type Mischief, type Missed } from '../core/mischief';
import { slipped } from '../core/notes';
import type { PerformanceResult } from '../core/scoring';
import { activeGroup } from '../core/groups';
import type { Student } from '../core/types';
import { getProfile } from '../data/students';
import { getEnding, getEndingClip } from '../data/endings';
import { getClip, getMove } from '../data/moves';
import { COUNT_IN, Director, newPlacement } from '../dance/director';
import { formation, reach } from '../dance/formation';
import { Antics } from '../dance/mischief';
import { smooth } from '../dance/pose';
import { player, type Tune } from '../music/player';
import { arrange } from '../music/score';
import { getTrack } from '../music/tracks';
import type { Backdrop } from '../stage/scenery';
import type { App, Screen } from './app';
import { announce, h, points } from './dom';
import { listNames } from './knowing';
import { choices, Classroom, DOING, type Incident } from './mischief';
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
  /** Who messes about, in a rehearsal. */
  mischief?: readonly Mischief[];
  /** `finished` is false if the player stopped it before the end. `missed` is what anyone did not dance, by id. */
  onEnd(finished: boolean, missed: Record<string, Missed>): void;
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
  const classroom = new Classroom(director, spots, show.mischief ?? [], (id) => order.findIndex((i) => show.cast[i].id === id));
  const antics = new Antics(director, spots);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Names lie on the floor at each dancer's feet, clear of the dancing. Nothing written says how anyone is doing.
  // In class they are buttons too, for speaking to someone without a mouse. They all look the same, whoever is behaving.
  const tags = team.map((s, i) =>
    show.backdrop
      ? h('span', { class: 'floor-name' }, s.name)
      : h('button', { class: 'floor-name', tabindex: i ? '-1' : '0', on: { click: (e) => (e.stopPropagation(), speakTo(i)), keydown: (e) => alongNames(e, i) } }, s.name),
  );
  const alongNames = (e: KeyboardEvent, i: number) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!by) return;
    e.preventDefault();
    const here = tags.filter((tag) => !tag.hidden);
    const next = here[(here.indexOf(tags[i]) + by + here.length) % here.length];
    tags.forEach((tag) => (tag.tabIndex = tag === next ? 0 : -1));
    next.focus();
  };
  /** What someone messing about can be heard saying. Pressing it is the same as pressing them. */
  const bubbles = classroom.incidents.map((one) => h('span', { class: 'heard', hidden: true, 'aria-hidden': 'true', on: { click: (e) => (e.stopPropagation(), speakTo(one.dancer)) } }, DOING[one.kind].says));
  const said = h('p', { class: 'class-news', role: 'status' });
  let quiet = 0;
  const tell = (text: string) => {
    said.textContent = text;
    quiet = 3;
  };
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
        keepTime();
      },
    },
  }, 'Pause');
  // Music and dance both stop while the tab is hidden, and carry on together afterwards.
  const keepTime = () => {
    if (document.hidden || pausedByPlayer || open) tune?.pause();
    else tune?.resume();
  };
  const onVisibility = keepTime;

  /** What the player is deciding about, if anything. The music waits for them. */
  let open: HTMLElement | null = null;
  let beat = 0;
  const closeChoices = (focus: HTMLElement) => {
    open?.remove();
    open = null;
    keepTime();
    focus.focus({ preventScroll: true });
  };
  const speakTo = (i: number) => {
    if (open || ended || !tune || classroom.isOut(i)) return;
    const { name, id } = team[i];
    const one: Incident | undefined = classroom.spokenTo(i, beat);
    if (!one) return tell(`${name} is getting on with it.`);
    const doing = DOING[one.kind];
    open = choices(name, `${name} ${beat < one.to ? doing.now : doing.then} ${team[one.at].name}`, mixSeed(app.state.seed, 8, app.state.rehearsalsFinished), {
      sendOut: () => {
        Object.assign(one, { dealt: beat, sentOut: true });
        tell(`${name} heads out. They can catch up next time.`);
        closeChoices(pause);
      },
      promised: () => {
        one.dealt = beat;
        app.update(promise(app.state, id));
      },
      close: () => closeChoices(tags[i]),
    });
    keepTime();
    element.append(open);
    open.querySelector<HTMLElement>('button')!.focus({ preventScroll: true });
  };

  const view = h('div', { class: packed ? 'show-view packed' : 'show-view', on: { click: (e) => {
    if (show.backdrop) return;
    const box = view.getBoundingClientRect();
    const pressed = app.stage.dancerAt(e.clientX - box.left, e.clientY - box.top);
    if (pressed !== null) speakTo(pressed);
  } } }, tags, bubbles);
  const element = h(
    'main',
    { class: `show ${show.backdrop ? 'theatre' : 'rehearsal'}` },
    view,
    h('div', { class: 'show-title' }, h('h1', {}, show.title), h('p', {}, h('b', {}, activeGroup(app.state).name), !show.backdrop && ['. ', h('span', { class: 'hint' }, 'Watch closely: you can write to each dancer afterwards. '), 'A ring on the floor means they slipped. ', absent.length > 0 && `${listNames(absent)} ${absent.length === 1 ? 'is' : 'are'} away.`])),
    spoken,
    !show.backdrop && said,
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
    show.onEnd(danced, Object.fromEntries(team.flatMap((s, i) => {
      const missed = classroom.missed(i);
      return missed ? [[s.id, missed]] : [];
    })));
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
      const noticed = new Set<Incident>();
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
        beat = now;
        if (!open && (quiet -= seconds) <= 0 && said.textContent) said.textContent = '';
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
          spoken.textContent = narrate(result, scored, show.cast.map((s) => getProfile(s.id).name), (i) => classroom.missesMove(order.indexOf(i), scored));
          total += points;
          score.textContent = total.toLocaleString('en-GB');
          gain.textContent = `+${points}`;
          if (!calm) gain.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none', offset: 0.2 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: 1300, fill: 'forwards' });
          scored++;
        }
        for (const one of classroom.incidents) {
          if (now < one.from || noticed.has(one)) continue;
          noticed.add(one);
          spoken.textContent = `${team[one.dancer].name} has stopped dancing and ${DOING[one.kind].now} ${team[one.at].name}.`;
        }
        spots.forEach((_, i) => {
          const acts = classroom.acts(i);
          if (acts.length) result.moves.forEach((_, move) => now >= director.cruxBeat(move) && classroom.missesMove(i, move) && director.forgive(move, i));
          director.place(i, Math.max(0, now), placement);
          antics.place(i, now, placement, acts);
          app.stage.place(i, placement);
        });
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
          const lit = latest >= 0 && moves[latest].slipped[i] && !classroom.missesMove(i, latest) ? (1 - classroom.away(i, now)) * smooth(since / 0.2) * (1 - smooth((since - RING_BEATS + 0.6) / 0.6)) : 0;
          app.stage.light(i, lit);
          const { x, y } = app.stage.feetOnScreen(i);
          tag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, 7px)`;
          if (classroom.isOut(i) && (x < -30 || x > view.clientWidth + 30)) {
            app.stage.show(i, false);
            tag.hidden = true;
          }
        });
        classroom.incidents.forEach((one, i) => {
          bubbles[i].hidden = now < one.from + 0.3 || now > Math.min(one.to, one.dealt ?? Infinity);
          if (bubbles[i].hidden) return;
          const { x, y } = app.stage.headOnScreen(one.dancer);
          bubbles[i].style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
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
      team.forEach((_, i) => {
        app.stage.light(i, 0);
        app.stage.show(i, true);
      });
    },
  };
}
