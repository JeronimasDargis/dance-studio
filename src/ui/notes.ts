import { canHaveNote, changeDraft, draftFor, MAX_IMPROVEMENTS, MAX_NOTE, spokenTo, understood, type Verdict } from '../core/notes';
import { SKILLS, type Skill } from '../core/types';
import { getProfile } from '../data/students';
import { idle, newPlacement } from '../dance/director';
import { formation } from '../dance/formation';
import { smooth } from '../dance/pose';
import { REACTION, react } from '../dance/reaction';
import { floorHeight } from '../dance/skeleton';
import type { App, Screen } from './app';
import { announce, h, plural, refill } from './dom';
import { SKILL_NAMES } from './labels';
import { readNote } from './noteReader';
import { pastNotes, VERDICT_NAMES } from './pastNotes';
import { portrait } from './portrait';
import { FEW, roomDepth, roomShot } from './room';

/** After a rehearsal: speak to each dancer, and write to them. `held` says what the player was trying to do instead. */
export function notesScreen(app: App, held?: string): Screen {
  const notes = app.state.openNotes!;
  const ids = spokenTo(app.state);
  const group = app.state.openNotes!.group === app.state.active ? [...(app.state.groups.find((g) => g.id === notes.group)?.lineUp ?? app.state.lineUp)] : [];
  // They stand as they danced, if the group is still as it was.
  const standing = [...group.filter((id) => ids.includes(id)), ...ids.filter((id) => !group.includes(id))];
  const team = standing.map(getProfile);
  const spots = formation(standing.length);
  /** Seconds since each was last told something, and what it was. */
  const told = standing.map((): { since: number; verdict: Verdict } => ({ since: Infinity, verdict: 'good' }));
  const forward = standing.map(() => 0);
  let chosen = standing[0];

  const tags = team.map((s) => h('span', { class: 'name-tag' }, s.name));
  const view = h('div', { class: 'register-view notes-view', on: { click: pressStage } }, h('div', { class: team.length > FEW ? 'names many' : 'names' }, tags));
  const list = h('ul', { class: 'note-dancers', 'aria-label': 'Dancers', on: { keydown: keys } });
  const who = h('div', { class: 'note-who' });
  const verdicts = h('div', { class: 'verdicts', role: 'group', 'aria-label': 'How did they do?' });
  const box = h('textarea', { id: 'note-text', 'aria-describedby': 'note-rule', rows: 2, maxlength: MAX_NOTE, placeholder: 'What should they improve?', on: { input: typed, keydown: (e) => void (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && (e.preventDefault(), next(true))) } });
  const about = h('div', { class: 'note-about' });
  const rule = h('p', { id: 'note-rule', class: 'note-rule' });
  const writing = h('div', { class: 'writing' }, h('label', { for: 'note-text' }, 'Your note'), rule, box, about);
  const spent = h('p', { class: 'note-spent' });
  const past = h('div', {});
  const foot = h('div', { class: 'actions' });

  const change = (change: Parameters<typeof changeDraft>[2]) => app.update(changeDraft(app.state, chosen, change));
  const nameOf = (id: string) => getProfile(id).name;
  const statusOf = (id: string) => {
    const { verdict, text, skills } = draftFor(app.state, id);
    return [verdict && VERDICT_NAMES[verdict].toLowerCase(), text.trim() && (skills.length ? `note about ${skills.map((s) => SKILL_NAMES[s].toLowerCase()).join(', ')}` : 'note with no skill chosen'), !canHaveNote(app.state, id) && 'has had their note'].filter(Boolean).join(', ') || 'nothing said yet';
  };

  function choose(id: string, focusKey?: string): void {
    chosen = id;
    draw(focusKey);
    list.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function tell(verdict: Verdict): void {
    const same = draftFor(app.state, chosen).verdict === verdict;
    change({ verdict: same ? null : verdict });
    if (!same) {
      told[standing.indexOf(chosen)] = { since: 0, verdict };
      announce(`${nameOf(chosen)} ${verdict === 'good' ? 'jumps for joy' : 'looks down, then nods'}.`);
    }
    drawList();
    drawVerdicts();
    drawFoot();
  }
  function typed(): void {
    const { corrected } = draftFor(app.state, chosen);
    const before = draftFor(app.state, chosen).skills.join();
    // An emptied note starts afresh.
    const kept = box.value.trim() ? corrected : {};
    change({ text: box.value, corrected: kept, skills: understood(box.value, readNote(box.value), kept) });
    drawAbout();
    drawList();
    drawFoot();
    const { skills } = draftFor(app.state, chosen);
    if (skills.join() !== before) announce(skills.length ? `Understood as ${skills.map((s) => SKILL_NAMES[s].toLowerCase()).join(', ')}.` : 'No skill found yet.');
  }
  function toggle(skill: Skill): void {
    const { text, skills, corrected } = draftFor(app.state, chosen);
    if (!text.trim()) return void announce('Write the note first.');
    const on = skills.includes(skill);
    if (!on && skills.length >= MAX_IMPROVEMENTS) return void announce(`${MAX_IMPROVEMENTS} improvements is the most in one note. Take one off first.`);
    const after = { ...corrected, [skill]: !on };
    change({ corrected: after, skills: understood(text, readNote(text), after) });
    drawAbout();
    drawList();
    drawFoot();
  }
  /** On to the next dancer who has not been spoken to, or simply the next. */
  function next(stayInBox: boolean): void {
    const from = standing.indexOf(chosen);
    const order = [...standing.slice(from + 1), ...standing.slice(0, from)];
    const id = order.find((o) => !app.state.openNotes!.drafts[o]) ?? order[0];
    if (!id) return;
    choose(id);
    announce(`${nameOf(id)}: ${statusOf(id)}.`);
    if (stayInBox && canHaveNote(app.state, id)) box.focus();
  }

  function keys(e: KeyboardEvent): void {
    const at = standing.indexOf((e.target as HTMLElement).dataset.dancer ?? '');
    const to = { ArrowLeft: at - 1, ArrowUp: at - 1, ArrowRight: at + 1, ArrowDown: at + 1, Home: 0, End: standing.length - 1 }[e.key];
    if (at < 0 || to === undefined) return;
    e.preventDefault();
    const id = standing[to];
    if (id) choose(id, `dancer-${id}`);
  }
  function pressStage(e: MouseEvent): void {
    const edge = view.getBoundingClientRect();
    const at = app.stage.dancerAt(e.clientX - edge.x, e.clientY - edge.y);
    if (at !== null) choose(standing[at]);
  }

  function drawList(focusKey?: string): void {
    refill(
      list,
      team.map((profile, i) => {
        const id = standing[i];
        const { verdict, text, skills } = draftFor(app.state, id);
        const mark = text.trim() ? (skills.length ? '✎' : '?') : verdict ? '✓' : '';
        return h(
          'li',
          {},
          h('button', { class: `note-dancer${canHaveNote(app.state, id) ? '' : ' had'}`, 'data-key': `dancer-${id}`, 'data-dancer': id, tabindex: id === chosen ? '0' : '-1', 'aria-pressed': String(id === chosen), 'aria-label': `${profile.name}, ${statusOf(id)}`, on: { click: () => choose(id) } }, portrait(profile), h('span', { class: 'place-name' }, profile.name), mark && h('i', { class: `note-mark ${text.trim() && !skills.length ? 'unclear' : ''}` }, mark)),
        );
      }),
      focusKey,
    );
  }
  function drawVerdicts(): void {
    const { verdict } = draftFor(app.state, chosen);
    refill(verdicts, (['good', 'work'] as const).map((v) => h('button', { class: `tell ${v}`, 'data-key': `tell-${v}`, 'aria-pressed': String(verdict === v), on: { click: () => tell(v) } }, h('span', { 'aria-hidden': 'true' }, v === 'good' ? '★' : '↗'), VERDICT_NAMES[v])));
  }
  function drawAbout(): void {
    const { text, skills } = draftFor(app.state, chosen);
    const blank = !text.trim();
    refill(about, [
      h('p', {}, blank ? `Up to ${MAX_IMPROVEMENTS} improvements: turns, leaps, jumps or timing. Steps are timing.` : skills.length ? 'I read this as being about these. Tap to change any.' : 'I cannot tell which skill you mean. Tap one or more.'),
      h('div', { class: 'note-skills', role: 'group', 'aria-label': 'What the note is about' }, SKILLS.map((skill) => h('button', { class: `note-skill ${skill}`, 'data-key': `about-${skill}`, 'aria-pressed': String(skills.includes(skill)), 'aria-disabled': blank ? 'true' : undefined, on: { click: () => toggle(skill) } }, SKILL_NAMES[skill]))),
    ]);
  }
  function drawFoot(): void {
    const written = ids.filter((id) => draftFor(app.state, id).skills.length).length;
    refill(foot, [
      standing.length > 1 && h('button', { class: 'secondary', 'data-key': 'next', on: { click: () => next(false) } }, 'Next dancer'),
      h('button', { class: 'primary', 'data-key': 'finish', on: { click: () => app.finishNotes() } }, written ? `Finish with ${plural(written, 'note')}` : 'Finish without notes'),
    ]);
  }
  function draw(focusKey?: string): void {
    drawList(focusKey);
    const profile = getProfile(chosen);
    const can = canHaveNote(app.state, chosen);
    refill(who, [portrait(profile), h('h2', {}, profile.name)]);
    drawVerdicts();
    box.value = draftFor(app.state, chosen).text;
    box.setAttribute('aria-label', `Your note to ${profile.name}`);
    // Everyone who is lost is late, which looks like poor timing and is not.
    const lost = notes.knowledge[notes.cast.findIndex((s) => s.id === chosen)]?.moves.includes(false);
    refill(rule, [h('b', {}, 'Only write what you saw: one wrong improvement spoils the note.'), lost && ` Being late in a move ${profile.name} is still learning is not a timing problem.`]);
    writing.hidden = !can;
    spent.hidden = can;
    spent.textContent = `${profile.name} has already had a note. They can have another after their next competition.`;
    drawAbout();
    refill(past, [pastNotes(app.state.pastNotes[chosen], `past-${chosen}`)]);
    drawFoot();
  }
  draw();

  return {
    element: h(
      'main',
      { class: 'register notes' },
      view,
      h(
        'section',
        { class: 'register-panel', 'aria-labelledby': 'notes-title' },
        h('div', { class: 'register-head' }, h('h1', { id: 'notes-title' }, `Notes: ${notes.groupName}`), h('button', { class: 'quiet', on: { click: () => app.show('studio') } }, 'Later')),
        held ? h('p', { class: 'register-status' }, held) : h('p', { class: 'keys-help' }, 'Press a dancer, say how it went, then write what to improve. ', h('span', { class: 'hint' }, 'You see who did what once you finish.')),
        list,
        h('div', { class: 'note-editor' }, h('div', { class: 'note-top' }, who, verdicts), writing, spent, past),
        h('div', { class: 'register-foot' }, foot),
      ),
    ),
    start() {
      app.stage.mount(view);
      app.stage.setPlace('studio');
      app.stage.setCast(team);
      app.stage.setRoom(0, roomDepth(team.length));
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const placement = newPlacement();
      let time = 0;
      app.animate((seconds) => {
        time += seconds;
        spots.forEach((spot, i) => {
          idle(placement.pose, time, i);
          told[i].since += seconds;
          const hop = told[i].since < REACTION ? react(placement.pose, told[i].verdict, told[i].since) : 0;
          // Whoever is being spoken to steps forward.
          forward[i] = Math.min(1, Math.max(0, forward[i] + (standing[i] === chosen ? 1 : -1) * seconds * (calm ? 99 : 4)));
          Object.assign(placement, { x: spot.x, z: spot.z + 0.45 * smooth(forward[i]), yaw: spot.x * -5, y: floorHeight(placement.pose) + (calm ? 0 : hop) });
          app.stage.place(i, placement);
        });
        app.stage.render(roomShot(spots));
        tags.forEach((tag, i) => {
          tag.classList.toggle('speaking', standing[i] === chosen);
          const { x, y } = app.stage.headOnScreen(i);
          tag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
        });
      });
    },
  };
}
