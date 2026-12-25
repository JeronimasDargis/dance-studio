import { clearlyOff } from '../core/notes';
import type { PerformanceResult } from '../core/scoring';
import type { Outcome } from '../core/types';
import { getMove } from '../data/moves';
import { listNames } from './knowing';

const DOES: Record<Exclude<Outcome, 'clean'>, [string, string]> = { fall: ['falls', 'fall'], stumble: ['stumbles', 'stumble'], wobble: ['wobbles', 'wobble'] };

/** One move in words, for a screen reader: only what the stage shows, including whether the floor lit up. `absent` is anyone who was not dancing it. */
export function narrate(result: PerformanceResult, move: number, names: readonly string[], absent: (i: number) => boolean = () => false): string {
  const { moveId, outcomes, own, confused, timing } = result.moves[move];
  const say = (picks: (i: number) => boolean, one: string, many: string) => {
    const who = names.filter((_, i) => picks(i) && !absent(i));
    return who.length ? `${listNames(who, who.length)} ${who.length === 1 ? one : many}.` : '';
  };
  const said = [
    ...(['fall', 'stumble', 'wobble'] as const).flatMap((o) => [
      say((i) => outcomes[i] === o && own[i] !== 'clean', ...DOES[o]),
      say((i) => outcomes[i] === o && own[i] === 'clean', `${DOES[o][0]}, only from being lost`, `${DOES[o][1]}, only from being lost`),
    ]),
    say((i) => clearlyOff(result, move, i) && timing[i] < 0, 'is early', 'are early'),
    say((i) => clearlyOff(result, move, i) && timing[i] > 0, 'is late', 'are late'),
    say((i) => confused[i] && outcomes[i] === 'clean', 'is lost, and copies the others', 'are lost, and copy the others'),
  ].filter(Boolean);
  return `${getMove(moveId).name}. ${said.join(' ') || 'No slips.'}`;
}
