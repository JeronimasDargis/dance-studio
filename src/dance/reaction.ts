import { AT, smooth, type FlatPose } from './pose';

/** Seconds a dancer takes to react to what they are told. */
export const REACTION = 2.2;

/** Adds a dancer's reaction to however they are standing. Returns how far they hop off the floor, in metres. */
export function react(pose: FlatPose, kind: 'good' | 'work', seconds: number): number {
  if (seconds < 0 || seconds >= REACTION) return 0;
  const amount = smooth(seconds / 0.25) * (1 - smooth((seconds - REACTION + 0.5) / 0.5));
  const towards = (at: number, angle: number) => (pose[at] += (angle - pose[at]) * amount);
  if (kind === 'good') {
    // Both arms up, looking up, and two happy hops.
    for (const arm of [AT.armL, AT.armR]) [150, 32, 0, 14].forEach((angle, i) => towards(arm + i, angle));
    towards(AT.head, -14);
    towards(AT.head + 1, 0);
    return seconds < 1.4 ? 0.16 * Math.abs(Math.sin((seconds * Math.PI) / 0.7)) : 0;
  }
  // Head down and shoulders forward, then two firm nods: they have heard, and will work on it.
  const nod = seconds > 0.9 ? 16 * Math.sin((seconds - 0.9) * Math.PI * 3.2) : 0;
  towards(AT.spine, 20);
  towards(AT.head, 34 + nod);
  towards(AT.head + 1, 0);
  for (const arm of [AT.armL, AT.armR]) [16, 6, 0, 8].forEach((angle, i) => towards(arm + i, angle));
  return 0;
}
