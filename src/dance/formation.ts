export interface Spot {
  /** Metres across the stage, positive to the audience's right. */
  x: number;
  /** Metres towards the audience. */
  z: number;
}

/** Evenly spaced across the stage, stepping back a row each time, so nobody is hidden and everyone has room for a full split. */
function stagger(count: number, step: number, rows: readonly number[]): Spot[] {
  return Array.from({ length: count }, (_, i) => ({ x: (i - (count - 1) / 2) * step, z: rows[i % rows.length] }));
}

/** Where the camera is for a crowd, near enough, in metres in front of the middle of the stage. */
const EYE = 16;
/** Four rows deep for a crowd. Nearer rows stand closer together and further ones wider apart, so the gaps look even from the front. */
function fourRows(count: number): Spot[] {
  const spots = stagger(count, 0.86, [3.15, 1.05, -1.05, -3.15]).map((s) => ({ ...s, x: s.x * (1 - s.z / EYE) }));
  const middle = spots.reduce((sum, s) => sum + s.x, 0) / count;
  return spots.map((s) => ({ ...s, x: s.x - middle }));
}

const FOUR: readonly Spot[] = [
  { x: -2.4, z: 1.05 },
  { x: -0.8, z: -1.15 },
  { x: 0.8, z: 1.05 },
  { x: 2.4, z: -1.15 },
];

/** Where each dancer stands, from the audience's left, for a team of this size. */
export function formation(size: number): readonly Spot[] {
  if (size <= 1) return [{ x: 0, z: 0.3 }];
  if (size === 2) return stagger(2, 2.8, [0.3]);
  if (size === 3) return stagger(3, 1.6, [-1.05, 1.05]);
  if (size === 4) return FOUR;
  if (size <= 6) return stagger(size, 1.4, [1.1, -1.1]);
  if (size > 10) return fourRows(size);
  // Distance draws the back row in towards the middle, so spread it to keep everyone's gap on screen even.
  return stagger(size, 0.95, [2.1, 0, -2.1]).map((s) => (s.z < 0 ? { ...s, x: s.x * 1.12 } : s));
}

/** The places in each row, front row first, each from the audience's left. */
export function rows(spots: readonly Spot[]): number[][] {
  const depths = [...new Set(spots.map((s) => s.z))].sort((a, b) => b - a);
  return depths.map((z) => spots.flatMap((s, i) => (s.z === z ? [i] : [])).sort((a, b) => spots[a].x - spots[b].x));
}

/** How far the outside dancers stand from the middle. */
export const reach = (spots: readonly Spot[]) => Math.max(...spots.map((s) => Math.abs(s.x)));
