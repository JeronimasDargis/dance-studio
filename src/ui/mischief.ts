import { MISCHIEF_MOVES, type Mischief, type MischiefKind, type Missed } from '../core/mischief';
import { MESSAGES_HOME } from '../data/parents';
import { Antics, type Act } from '../dance/mischief';
import type { Director } from '../dance/director';
import type { Spot } from '../dance/formation';
import { h, refill } from './dom';

/** What they are doing, what they were doing, and what can be heard of it. The name of whoever they do it to follows. */
export const DOING: Record<MischiefKind, { now: string; then: string; says: string }> = {
  chat: { now: 'is chatting to', then: 'was chatting to', says: 'psst, psst!' },
  faces: { now: 'is pulling faces at', then: 'was pulling faces at', says: 'blehhh!' },
  poke: { now: 'keeps poking', then: 'kept poking', says: 'poke, poke!' },
  'show-off': { now: 'is showing off to', then: 'was showing off to', says: 'watch me!' },
};

/** Beats after someone has stopped messing about in which the player can still say something. */
const STILL_FRESH = 8;
/** How many people one dancer distracts, at most. */
const DISTRACTS = 2;

/** One dancer messing about, as it plays out. Everyone is known by their place among those dancing. */
export interface Incident {
  dancer: number;
  kind: MischiefKind;
  /** Whoever is nearest. */
  at: number;
  /** Those close enough to be distracted. */
  near: number[];
  from: number;
  /** When they would stop by themselves. */
  to: number;
  /** When the others stop dancing to look, and when they carry on. */
  distracts: number;
  distracted: number;
  /** When the player dealt with it. */
  dealt?: number;
  sentOut?: boolean;
}

/** Keeps track of who is not dancing in a rehearsal, and why. */
export class Classroom {
  readonly incidents: Incident[];

  constructor(
    private readonly director: Director,
    spots: readonly Spot[],
    mischief: readonly Mischief[],
    placeOf: (id: string) => number,
  ) {
    const begins = (move: number) => director.segments[move]?.start ?? director.endStart;
    const busy = mischief.map((m) => placeOf(m.dancer));
    this.incidents = mischief.map(({ kind, move }, i) => {
      const dancer = busy[i];
      const far = (other: number) => Math.hypot(spots[other].x - spots[dancer].x, spots[other].z - spots[dancer].z);
      const others = spots.map((_, n) => n).filter((n) => n !== dancer).sort((a, b) => far(a) - far(b));
      const most = Math.min(DISTRACTS, Math.ceil(others.length / 2));
      return { dancer, kind, at: others[0], near: others.filter((n) => !busy.includes(n)).slice(0, most), from: begins(move) + 0.3, to: begins(move + MISCHIEF_MOVES), distracts: begins(move + 1) + 0.2, distracted: begins(move + 2) };
    });
  }

  /** Whatever a dancer is doing besides dancing, in order. */
  acts(dancer: number): Act[] {
    return this.incidents.flatMap((one): Act[] => {
      const stops = Math.min(one.to, one.dealt ?? Infinity);
      const leaves: Act[] = one.sentOut ? [{ does: 'leave', from: one.dealt!, to: Infinity, at: null }] : [];
      if (one.dancer === dancer) return [{ does: one.kind, from: one.from, to: stops, at: one.at }, ...leaves];
      const until = Math.min(one.distracted, stops);
      return one.near.includes(dancer) && until > one.distracts ? [{ does: 'giggle', from: one.distracts, to: until, at: one.dancer }] : [];
    });
  }

  /** How far a dancer is from dancing: 0 is dancing, 1 is not at all. */
  away(dancer: number, beat: number): number {
    return Math.max(0, ...this.acts(dancer).map((act) => Antics.strength(act, beat)));
  }

  /** Whether they missed the part of the dance that comes at a beat of their own. */
  private misses(dancer: number, beat: number): boolean {
    return this.acts(dancer).some((act) => beat >= act.from && beat < act.to);
  }

  missesMove(dancer: number, move: number): boolean {
    return this.misses(dancer, this.director.cruxBeat(move) + (this.director.segments[move].timing?.[dancer] ?? 0));
  }

  /** Everything a dancer did not dance, once it is over. Nothing, if they danced it all. */
  missed(dancer: number): Missed | null {
    const moves = this.director.segments.flatMap((_, move) => (this.missesMove(dancer, move) ? [move] : []));
    const ending = this.misses(dancer, this.director.hitBeat);
    return moves.length || ending ? { moves, ending } : null;
  }

  /** What a dancer can be spoken to about now: something they are doing, or have only just stopped. */
  spokenTo(dancer: number, beat: number): Incident | undefined {
    return this.incidents.find((one) => one.dancer === dancer && one.dealt === undefined && beat >= one.from + 0.2 && beat < one.to + STILL_FRESH);
  }

  isOut = (dancer: number): boolean => this.incidents.some((one) => one.dancer === dancer && one.sentOut);
}

/** What the player can do about someone messing about. The music waits while it is open. */
export function choices(name: string, about: string, reply: number, on: { sendOut(): void; promised(): void; close(): void }): HTMLElement {
  const title = h('h2', { id: 'choices-title', tabindex: '-1' }, about);
  const body = h('div', { class: 'choices-body' });
  const panel = h('div', { class: 'choices', role: 'dialog', 'aria-labelledby': 'choices-title', on: { keydown: (e) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    on.close();
  } } }, title, body);
  const show = (heading: string, children: Parameters<typeof refill>[1], focus: string) => {
    title.textContent = heading;
    refill(body, children, focus);
  };
  show(about, [
    h('div', { class: 'actions' },
      h('button', { class: 'primary', 'data-key': 'send-out', on: { click: on.sendOut } }, 'Send out'),
      h('button', { class: 'secondary', 'data-key': 'contact', on: { click: write } }, 'Contact parent'),
      h('button', { class: 'quiet', on: { click: on.close } }, 'Let it go')),
  ], '');
  function write(): void {
    show(`Message ${name}’s parent`, [
      h('ul', { class: 'messages' }, MESSAGES_HOME.map(({ text, replies }, i) => h('li', {}, h('button', { class: 'secondary', 'data-key': `message-${i}`, on: { click: () => sent(text(name), replies[reply % replies.length]) } }, text(name))))),
      h('p', { class: 'pretend' }, 'Just pretend: nothing leaves the game.'),
    ], 'message-0');
  }
  function sent(message: string, back: string): void {
    on.promised();
    show(`${name}’s parent replied`, [
      h('p', { class: 'message mine' }, h('span', { class: 'sr-only' }, 'You wrote: '), message),
      h('p', { class: 'message theirs', role: 'status' }, back),
      h('p', { class: 'pretend' }, `${name} has promised to behave for the next few rehearsals.`),
      h('div', { class: 'actions' }, h('button', { class: 'primary', 'data-key': 'carry-on', on: { click: on.close } }, 'Carry on dancing')),
    ], 'carry-on');
  }
  return panel;
}
