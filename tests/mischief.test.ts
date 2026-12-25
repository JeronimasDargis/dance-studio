import { describe, expect, it } from 'vitest';
import firstSave from './fixtures/save-v1.json?raw';
import secondSave from './fixtures/save-v2.json?raw';
import { fillRegister, finishRehearsal, openRegister, whoIsHere } from '../src/core/attendance';
import { danceOf, groupKnowledge, knowledgeOf, knowsAll } from '../src/core/knowledge';
import { GOOD_FOR, KINDS, mischiefFor, promise, type Missed } from '../src/core/mischief';
import { finishNotes, openNotes, rehearsalResult, struggles } from '../src/core/notes';
import type { GameState } from '../src/core/progression';
import { newGame, parseSave, serialise } from '../src/core/save';
import { judgePerformance } from '../src/core/scoring';
import { dismiss } from '../src/core/team';
import { ENDING_IDS } from '../src/data/endings';
import { getClip, getMove, MOVE_KINDS } from '../src/data/moves';
import { MESSAGES_HOME } from '../src/data/parents';
import { Director, newPlacement } from '../src/dance/director';
import { formation } from '../src/dance/formation';
import { Antics } from '../src/dance/mischief';
import { TRACK_IDS } from '../src/music/tracks';
import { Classroom } from '../src/ui/mischief';

const load = (text: string) => parseSave(text, MOVE_KINDS, ENDING_IDS, TRACK_IDS)!;
const ROUTINE = ['pirouette', 'fouettes', 'grand-jete', 'toe-touch', 'saute', 'charleston'];
const studio = (seed = 1): GameState => ({ ...newGame(seed), routine: ROUTINE });
const crowd = (n: number) => Array.from({ length: n }, (_, i) => `d${i}`);
const state = (seed: number, more: Partial<GameState> = {}) => ({ seed, rehearsalsFinished: 0, goodFor: {}, ...more });
const seeds = Array.from({ length: 6000 }, (_, i) => i * 7919 + 1);
/** A studio with everyone there for its next rehearsal. */
const allHere = () => studio(Array.from({ length: 200 }, (_, i) => i).find((s) => !openRegister(studio(s)).register!.away.length)!);
const danced = (s: GameState, missed: Record<string, Missed>) => {
  const ready = fillRegister(openRegister(s));
  const cast = whoIsHere(ready);
  return finishRehearsal(openNotes(ready, 1, cast, knowledgeOf(ready, danceOf(ready), cast), missed), missed);
};

describe('who messes about', () => {
  it('is usually nobody, sometimes one, and never more than two', () => {
    for (const [size, two] of [[4, 0], [15, 0.06]]) {
      const counts = [0, 0, 0];
      for (const seed of seeds) counts[mischiefFor(state(seed), crowd(size), 8).length]++;
      expect(counts[0] / seeds.length).toBeGreaterThan(0.58);
      expect(counts[1] / seeds.length).toBeCloseTo(0.32, 1);
      expect(Math.abs(counts[2] / seeds.length - two)).toBeLessThan(0.015);
    }
  });

  it('is as likely to be any dancer, in any way, and leaves time to notice', () => {
    const who: Record<string, number> = {};
    const how: Record<string, number> = {};
    for (const seed of seeds) {
      for (const m of mischiefFor(state(seed), crowd(6), 8)) {
        who[m.dancer] = (who[m.dancer] ?? 0) + 1;
        how[m.kind] = (how[m.kind] ?? 0) + 1;
        expect(m.move).toBeGreaterThanOrEqual(1);
        expect(m.move).toBeLessThanOrEqual(6);
      }
    }
    const even = (counts: Record<string, number>, n: number) => {
      const all = Object.values(counts).reduce((a, b) => a + b, 0);
      expect(Object.keys(counts)).toHaveLength(n);
      for (const c of Object.values(counts)) expect(c / all).toBeCloseTo(1 / n, 1);
    };
    even(who, 6);
    even(how, KINDS.length);
  });

  it('does not change when the game is loaded again or a rehearsal is stopped early', () => {
    for (let seed = 1; seed < 60; seed++) {
      const before = studio(seed);
      const ids = before.students.map((s) => s.id);
      const again = load(serialise({ ...before, rehearsalsDanced: 5 }));
      expect(mischiefFor(again, ids, 6)).toEqual(mischiefFor(before, ids, 6));
    }
  });

  it('is nobody on their own', () => expect(seeds.every((seed) => !mischiefFor(state(seed), ['d0'], 8).length)).toBe(true));
});

describe('contacting a parent', () => {
  const seed = seeds.find((s) => mischiefFor(state(s), crowd(4), 6).length)!;
  it('keeps them good for this rehearsal and the next few they come to, and nobody else misbehaves instead', () => {
    const [{ dancer }] = mischiefFor(state(seed), crowd(4), 6);
    expect(mischiefFor(state(seed, { goodFor: { [dancer]: 1 } }), crowd(4), 6)).toEqual([]);
    let s = promise(allHere(), 'mei');
    s = danced(s, {});
    expect(s.goodFor).toEqual({ mei: GOOD_FOR });
    let came = 0;
    while (s.goodFor.mei) {
      const before = s.attendance.mei.attended;
      s = danced({ ...s, openNotes: null }, {});
      came += s.attendance.mei.attended - before;
    }
    expect(came).toBe(GOOD_FOR);
  });
  it('is saved, and forgotten when they leave the studio', () => {
    const s = promise(studio(), 'mei');
    expect(load(serialise(s)).goodFor).toEqual(s.goodFor);
    expect(dismiss(s, 'mei').goodFor).toEqual({});
    expect(load(serialise({ ...s, goodFor: { mei: 99, nobody: 2, felix: 'x' } as never })).goodFor).toEqual({ mei: GOOD_FOR + 1 });
  });
  it('has a reply to every message', () => {
    for (const { text, replies } of MESSAGES_HOME) {
      expect(text('Mei')).toContain('Mei');
      expect(replies.length).toBeGreaterThan(1);
    }
  });
});

describe('missing part of a rehearsal', () => {
  const missed = { mei: { moves: [2, 3, 4, 5], ending: true }, felix: { moves: [3], ending: false } };
  const after = danced(allHere(), missed);
  const known = (s: GameState) => Object.fromEntries(groupKnowledge(s).map((k, i) => [s.students[i].id, k]));

  it('teaches them only what they danced', () => {
    expect(known(after).mei).toEqual({ moves: [true, true, false, false, false, false], ending: false });
    expect(known(after).felix).toEqual({ moves: [true, true, true, false, true, true], ending: true });
    expect(knowsAll(known(after).amara)).toBe(true);
    expect(known(load(serialise(after)))).toEqual(known(after));
  });
  it('can be put right at the next one, even if they miss something else', () => {
    let s = { ...after, openNotes: null };
    for (let i = 0; i < 6 && !knowsAll(known(s).felix); i++) s = { ...danced(s, { felix: { moves: [0], ending: false } }), openNotes: null };
    expect(knowsAll(known(s).felix)).toBe(true);
  });
  it('never makes anyone forget what they knew', () => {
    const all = danced(allHere(), {});
    expect(known(danced({ ...all, openNotes: null }, missed))).toEqual(known(all));
  });
  it('is not a mistake, and changes nothing for the others', () => {
    const { students } = studio();
    for (let seed = 1; seed < 40; seed++) {
      const whole = judgePerformance(ROUTINE.map(getMove), students, seed);
      const part = judgePerformance(ROUTINE.map(getMove), students, seed, undefined, missed);
      part.moves.forEach((m, at) =>
        students.forEach((s, i) => {
          if (m.missed[i]) expect([m.points[i], m.outcomes[i], m.own[i], m.timing[i], m.confused[i]]).toEqual([0, 'clean', 'clean', 0, false]);
          else expect([m.points[i], m.outcomes[i], m.timing[i]]).toEqual([whole.moves[at].points[i], whole.moves[at].outcomes[i], whole.moves[at].timing[i]]);
          expect(m.missed[i]).toBe(!!(missed as Record<string, Missed>)[s.id]?.moves.includes(at));
        }),
      );
      const mei = students.findIndex((s) => s.id === 'mei');
      for (const skill of struggles(part, mei)) expect(['turn', 'timing']).toContain(skill);
    }
  });
  it('still leaves them able to have a note, and survives a reload', () => {
    const again = load(serialise(after));
    expect(again.openNotes!.missed).toEqual(missed);
    expect(rehearsalResult(again, again.openNotes!, getMove)).toEqual(rehearsalResult(after, after.openNotes!, getMove));
    const drafts = { mei: { verdict: 'good' as const, text: 'turns', skills: ['turn' as const], corrected: {} } };
    const s = { ...again, openNotes: { ...again.openNotes!, drafts } };
    expect(finishNotes(s, rehearsalResult(s, s.openNotes, getMove)).given.mei.improvements).toHaveLength(1);
  });
});

describe('in class', () => {
  const spots = formation(6);
  const make = (move = 1) => {
    const director = new Director(ROUTINE.map((id) => ({ clip: getClip(id) })), spots);
    return { director, room: new Classroom(director, spots, [{ dancer: 'd2', kind: 'chat', move }], () => 2) };
  };
  it('distracts only the dancers beside them, for one move, if nobody does anything', () => {
    const { room } = make();
    const { near } = room.incidents[0];
    expect(near).toHaveLength(2);
    expect(room.missed(2)).toEqual({ moves: [1, 2, 3], ending: false });
    for (const n of near) expect(room.missed(n)).toEqual({ moves: [2], ending: false });
    for (const n of [0, 1, 3, 4, 5].filter((i) => !near.includes(i))) expect(room.missed(n)).toBeNull();
  });
  it('distracts nobody if it is dealt with quickly, and sending out lasts to the end', () => {
    const { director, room } = make();
    const [one] = room.incidents;
    const at = director.segments[1].start + 1;
    expect(room.spokenTo(2, at)).toBe(one);
    expect(room.spokenTo(one.near[0], at)).toBeUndefined();
    expect(room.spokenTo(2, one.from - 1)).toBeUndefined();
    one.dealt = at;
    for (const n of one.near) expect(room.missed(n)).toBeNull();
    expect(room.missed(2)?.moves ?? []).not.toContain(2);
    one.sentOut = true;
    expect(room.missed(2)).toEqual({ moves: [1, 2, 3, 4, 5], ending: true });
    expect(room.spokenTo(2, at + 1)).toBeUndefined();
  });
  it('moves without jumps, stays on the floor and walks off to the side', () => {
    const { director, room } = make();
    room.incidents[0].dealt = director.segments[2].start;
    room.incidents[0].sentOut = true;
    const antics = new Antics(director, spots);
    const out = newPlacement();
    let last: number[] | null = null;
    for (let beat = room.incidents[0].from - 1; beat < director.totalBeats; beat += 0.05) {
      director.place(2, beat, out);
      antics.place(2, beat, out, room.acts(2));
      for (const v of [out.x, out.y, out.z, out.yaw, ...out.pose]) expect(Number.isFinite(v)).toBe(true);
      const now = [out.x, out.y, out.z];
      if (last) expect(Math.hypot(...now.map((v, i) => v - last![i]))).toBeLessThan(0.3);
      last = now;
    }
    expect(Math.abs(out.x)).toBeGreaterThan(6);
  });
});

describe('older saves', () => {
  it('load as they were, with nobody in anyone’s bad books', () => {
    for (const text of [firstSave, secondSave]) {
      const s = load(text);
      expect(s.goodFor).toEqual({});
      expect(s.money).toBe(JSON.parse(text).money);
      expect(s.medals).toEqual(JSON.parse(text).medals ?? {});
    }
  });
  it('load with notes left open before anyone could miss anything', () => {
    const s = danced(allHere(), {});
    const { missed: _, ...notes } = s.openNotes!;
    expect(load(JSON.stringify({ ...JSON.parse(serialise(s)), openNotes: notes, goodFor: undefined })).openNotes).toEqual(s.openNotes);
  });
});
