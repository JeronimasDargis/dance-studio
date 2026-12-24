import { BODY } from './body';
import type { Leg } from './pose';

const DEG = 180 / Math.PI;

/**
 * Works out the leg angles that put a foot on a given spot, so standing poses can be
 * written as "foot here, hips this high" and both feet meet the floor.
 *
 * @param height hip joint above the ankle: 0.83 is a straight leg, 0.7 a plié, 0.55 deep
 * @param forward ankle in front of the hip (negative is behind)
 * @param out ankle outside the hip (negative crosses the centre line)
 */
export function plant(height: number, forward: number, out: number, turnout = 40, foot = 0): Leg {
  const a = BODY.thigh;
  const b = BODY.shin;
  const wanted = Math.hypot(height, forward, out);
  const length = Math.min(wanted, a + b - 0.0005);
  const v = [out / wanted, -height / wanted, forward / wanted];
  const turn = turnout / DEG;
  // Knee points over the toes: take the toe direction, squared up to the leg.
  const u = [Math.sin(turn), 0, Math.cos(turn)];
  const along = dot(u, v);
  const k = normalise([u[0] - along * v[0], u[1] - along * v[1], u[2] - along * v[2]]);
  const lift = Math.acos(clamp((a * a + length * length - b * b) / (2 * a * length)));
  const thigh = [0, 1, 2].map((i) => v[i] * Math.cos(lift) + k[i] * Math.sin(lift));
  const knee = Math.PI - Math.acos(clamp((a * a + b * b - length * length) / (2 * a * b)));
  // Front of the thigh: toe direction squared up to the thigh, in the plane of the bend.
  const front = [0, 1, 2].map((i) => k[i] * Math.cos(lift) - v[i] * Math.sin(lift));

  const angle = Math.acos(clamp(-thigh[1]));
  const flat = Math.hypot(thigh[0], thigh[2]) || 1;
  const axis = [-thigh[2] / flat, 0, thigh[0] / flat];
  // Undo the swing on the front vector; what is left is the twist about the thigh.
  const f = rotate(front, axis, -angle);
  return [(angle * DEG * thigh[2]) / flat, (angle * DEG * thigh[0]) / flat, Math.atan2(f[0], f[2]) * DEG, knee * DEG, foot];
}

const clamp = (x: number) => Math.min(1, Math.max(-1, x));
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const normalise = (a: number[]) => {
  const n = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / n, a[1] / n, a[2] / n];
};
function rotate(v: number[], k: number[], angle: number): number[] {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const d = dot(k, v) * (1 - c);
  const x = [k[1] * v[2] - k[2] * v[1], k[2] * v[0] - k[0] * v[2], k[0] * v[1] - k[1] * v[0]];
  return [0, 1, 2].map((i) => v[i] * c + x[i] * s + k[i] * d);
}
