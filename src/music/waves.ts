import { createRng } from '../core/rng';

/** Samples per second for the generated sounds. The browser converts when playing. */
export const RATE = 32000;
export const TAU = Math.PI * 2;

/** Works out a sound sample by sample. */
export const seconds = (length: number, at: (t: number, i: number) => number): Float32Array<ArrayBuffer> => {
  const out = new Float32Array(Math.round(length * RATE));
  for (let i = 0; i < out.length; i++) out[i] = at(i / RATE, i);
  // The last few milliseconds always fade to nothing, so no sound ends in a click.
  const tail = Math.min(out.length, 400);
  for (let i = 0; i < tail; i++) out[out.length - 1 - i] *= i / tail;
  return out;
};
export const frequency = (pitch: number) => 440 * 2 ** ((pitch - 69) / 12);

export function noise(seed: number): () => number {
  const rng = createRng(seed);
  return () => rng() * 2 - 1;
}
/** Simple filters that keep what is above or below a frequency. */
export function lowPass(cutoff: number): (x: number) => number {
  const k = 1 - Math.exp((-TAU * cutoff) / RATE);
  let y = 0;
  return (x) => (y += k * (x - y));
}
export function highPass(cutoff: number): (x: number) => number {
  const low = lowPass(cutoff);
  return (x) => x - low(x);
}

/** A sawtooth with its corners smoothed, so high notes do not whistle. `step` is cycles per sample. */
function saw(phase: number, step: number): number {
  let y = 2 * phase - 1;
  if (phase < step) y -= -((phase / step - 1) ** 2);
  else if (phase > 1 - step) y -= ((phase - 1) / step + 1) ** 2;
  return y;
}

/** Several slightly mistuned sawtooths, as in a string section or a big synth chord. `sway` adds vibrato. */
export function saws(pitch: number, detune: readonly number[], sway: (t: number) => number = () => 0): (t: number) => number {
  const f = frequency(pitch);
  const voices = detune.map((cents, i) => ({ step: (f * 2 ** (cents / 1200)) / RATE, phase: (i * 0.37) % 1 }));
  return (t) => {
    const bend = 1 + sway(t);
    let y = 0;
    for (const v of voices) {
      const step = v.step * bend;
      v.phase += step;
      if (v.phase >= 1) v.phase -= 1;
      y += saw(v.phase, step);
    }
    return y / Math.sqrt(voices.length);
  };
}

/** Bowed strings. They speak a little after the bow lands, and the vibrato grows in. */
export function bowed(pitch: number, detune: readonly number[], attack: number, bright: number, length = 4.4): Float32Array<ArrayBuffer> {
  const strings = saws(pitch, detune, (t) => 0.004 * Math.min(1, t / 0.5) * Math.sin(TAU * 5.4 * t));
  const [low, lower, rumble] = [lowPass(bright), lowPass(bright * 1.6), highPass(frequency(pitch) * 0.6)];
  return seconds(length, (t) => rumble(lower(low(strings(t)))) * Math.min(1, t / attack) * (0.85 + 0.15 * Math.exp(-t * 3)));
}
