import type { Spot } from '../dance/formation';
import type { Shot } from '../stage/stage';

/** More than this and the names get smaller and the camera looks from higher up, to keep the rows apart. */
export const FEW = 5;

/** The camera for dancers standing about in the studio. */
export function roomShot(spots: readonly Spot[]): Shot {
  const crowd = spots.length > 6;
  const several = spots.length > FEW;
  // Dancers near the front look bigger and further out, so leave them more room.
  const margin = crowd ? 0.6 : 0.85;
  const width = Math.max(4.6, ...spots.map((s) => 2 * (Math.abs(s.x) + margin) * (1 + s.z / 10)));
  return { x: 0, y: 0.95, width, height: crowd ? 5.8 : several ? 3.4 : 2.75, from: crowd ? 4.8 : several ? 2.6 : 1.6 };
}
