import type { Spot } from '../dance/formation';
import type { Shot } from '../stage/stage';

/** More than this and the names get smaller and the camera looks from higher up, to keep the rows apart. */
export const FEW = 5;

/** From this many the group stands four rows deep. */
export const PACKED = 11;

/** How much further back the studio wall goes, in metres, for a group of this size. */
export const roomDepth = (size: number): number => (size >= PACKED ? 2.6 : size > 6 ? 1.4 : 0);

/** The camera for dancers standing about in the studio. */
export function roomShot(spots: readonly Spot[]): Shot {
  const crowd = spots.length > 6;
  const several = spots.length > FEW;
  // Dancers near the front look bigger and further out, so leave them more room.
  const margin = crowd ? 0.6 : 0.85;
  const packed = spots.length >= PACKED;
  const width = Math.max(4.6, ...spots.map((s) => 2 * (Math.abs(s.x) + margin) * (1 + s.z / 10)));
  if (packed) return { x: 0, y: 0.7, width, height: 6.4, from: 6.2, tilt: 0.5 };
  return { x: 0, y: 0.95, width, height: crowd ? 5.8 : several ? 3.4 : 2.75, from: crowd ? 4.8 : several ? 2.6 : 1.6 };
}
