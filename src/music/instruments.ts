import { createRng } from '../core/rng';
import type { Instrument } from './arrangement';

/** Samples per second for the generated sounds. The browser converts when playing. */
export const RATE = 32000;
const TAU = Math.PI * 2;

/** How loud each instrument sits in the mix. */
export const MIX: Record<Instrument, number> = { ride: 0.1, hat: 0.1, brush: 0.1, snare: 0.17, stick: 0.3, bass: 0.42, vibes: 0.13 };
/** Left (-1) to right (1). */
export const PAN: Record<Instrument, number> = { ride: 0.35, hat: -0.3, brush: -0.12, snare: -0.05, stick: 0, bass: 0, vibes: 0.18 };

const seconds = (length: number, at: (t: number, i: number) => number): Float32Array<ArrayBuffer> => {
  const out = new Float32Array(Math.round(length * RATE));
  for (let i = 0; i < out.length; i++) out[i] = at(i / RATE, i);
  // The last few milliseconds always fade to nothing, so no sound ends in a click.
  const tail = Math.min(out.length, 400);
  for (let i = 0; i < tail; i++) out[out.length - 1 - i] *= i / tail;
  return out;
};
const frequency = (pitch: number) => 440 * 2 ** ((pitch - 69) / 12);

function noise(seed: number): () => number {
  const rng = createRng(seed);
  return () => rng() * 2 - 1;
}
/** Simple filters that keep what is above or below a frequency. */
function lowPass(cutoff: number): (x: number) => number {
  const k = 1 - Math.exp((-TAU * cutoff) / RATE);
  let y = 0;
  return (x) => (y += k * (x - y));
}
function highPass(cutoff: number): (x: number) => number {
  const low = lowPass(cutoff);
  return (x) => x - low(x);
}

/** Upright bass: a plucked string with a soft thump, warm enough to hear on small speakers. */
function bass(pitch: number): Float32Array<ArrayBuffer> {
  const f = frequency(pitch);
  const thump = noise(pitch);
  const soft = lowPass(500);
  const partials = [[1, 1, 1.5], [2, 0.62, 2.4], [3, 0.36, 3.6], [4, 0.16, 5.5], [5, 0.08, 8]];
  let phase = 0;
  return seconds(2.6, (t) => {
    // Starts a shade flat and slides up, as a finger does.
    phase += (TAU * f * (1 - 0.012 * Math.exp(-t * 45))) / RATE;
    let y = 0;
    for (const [n, level, decay] of partials) y += level * Math.exp(-t * decay) * Math.sin(phase * n);
    return Math.min(1, t / 0.004) * (y * 0.55 + soft(thump()) * 1.6 * Math.exp(-t * 70));
  });
}

/** Vibraphone: a pure note, the bright bar tone above it, and a slow tremolo. */
function vibes(pitch: number): Float32Array<ArrayBuffer> {
  const f = frequency(pitch);
  return seconds(3.4, (t) => {
    const tremolo = 1 - 0.16 * (0.5 - 0.5 * Math.cos(TAU * 4.6 * t));
    const body = Math.sin(TAU * f * t) * Math.exp(-t * 1.5);
    const bar = 0.22 * Math.sin(TAU * f * 4 * t) * Math.exp(-t * 7);
    const mallet = 0.05 * Math.sin(TAU * f * 9.9 * t) * Math.exp(-t * 45);
    return Math.min(1, t / 0.003) * tremolo * (body + bar + mallet);
  });
}

function ride(): Float32Array<ArrayBuffer> {
  const hiss = noise(1);
  const high = highPass(6000);
  const tones = [3170, 4230, 5410, 6830, 7990, 9340, 11200];
  return seconds(1.3, (t) => {
    let ring = 0;
    tones.forEach((f, i) => (ring += Math.sin(TAU * f * t + i * 1.7) / (i + 2.5)));
    const ping = Math.exp(-t * 26) * 0.75 + Math.exp(-t * 4.2) * 0.25;
    return Math.min(1, t / 0.001) * (ring * 0.6 * ping + high(hiss()) * (0.5 * Math.exp(-t * 40) + 0.13 * Math.exp(-t * 5)));
  });
}

/** Foot-closed hi-hat. */
function hat(): Float32Array<ArrayBuffer> {
  const hiss = noise(2);
  const high = highPass(7000);
  return seconds(0.09, (t) => Math.min(1, t / 0.001) * high(hiss()) * Math.exp(-t * 60) * 1.5);
}

/** A brush swept round the snare: swells quickly, then dies away. */
function brush(): Float32Array<ArrayBuffer> {
  const hiss = noise(3);
  const high = highPass(1500);
  const low = lowPass(5200);
  return seconds(0.42, (t) => low(high(hiss())) * Math.sin(Math.PI * Math.min(1, (t / 0.42) ** 0.45)) ** 1.5);
}

/** A brush tapped on the snare. */
function snare(): Float32Array<ArrayBuffer> {
  const hiss = noise(4);
  const high = highPass(1000);
  const low = lowPass(6500);
  return seconds(0.2, (t) => Math.min(1, t / 0.001) * (low(high(hiss())) * Math.exp(-t * 30) + 0.35 * Math.sin(TAU * 185 * t) * Math.exp(-t * 38)));
}

/** Rim click for the count-in. */
function stick(): Float32Array<ArrayBuffer> {
  return seconds(0.09, (t) => Math.min(1, t / 0.0006) * (0.7 * Math.sin(TAU * 1720 * t) * Math.exp(-t * 75) + 0.45 * Math.sin(TAU * 820 * t) * Math.exp(-t * 60)));
}

/** Makes the sound for one note, at full volume. */
export function synthesise(instrument: Instrument, pitch = 60): Float32Array<ArrayBuffer> {
  switch (instrument) {
    case 'bass': return bass(pitch);
    case 'vibes': return vibes(pitch);
    case 'ride': return ride();
    case 'hat': return hat();
    case 'brush': return brush();
    case 'snare': return snare();
    case 'stick': return stick();
  }
}
