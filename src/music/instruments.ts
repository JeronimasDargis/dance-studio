import * as more from './ensemble';
import type { Instrument } from './score';
import { bowed, frequency, highPass, lowPass, noise, RATE, saws, seconds, TAU } from './waves';

/** How loud each instrument sits in the mix. */
export const MIX: Record<Instrument, number> = {
  ride: 0.1, hat: 0.1, brush: 0.1, snare: 0.17, stick: 0.3, bass: 0.42, vibes: 0.13,
  kick: 0.5, clap: 0.2, 'open-hat': 0.07, crash: 0.16, riser: 0.1, 'synth-bass': 0.2, 'synth-chord': 0.055, hook: 0.1,
  piano: 0.2, violin: 0.12, strings: 0.06, cello: 0.15, pizzicato: 0.24, timpani: 0.35,
  'finger-bass': 0.21, sizzle: 0.16, backbeat: 0.28, soar: 0.085, scratch: 0.15,
  clave: 0.24, 'conga-open': 0.22, 'conga-slap': 0.2, 'conga-heel': 0.18, cowbell: 0.13, maracas: 0.08, timbale: 0.2, brass: 0.15,
  boom: 0.4, crack: 0.25, sub: 0.24, keys: 0.105, flute: 0.085,
  bandoneon: 0.1, staccato: 0.19, scrape: 0.18, knock: 0.2,
};
/** Left (-1) to right (1). */
export const PAN: Record<Instrument, number> = {
  ride: 0.35, hat: -0.3, brush: -0.12, snare: -0.05, stick: 0, bass: 0, vibes: 0.18,
  kick: 0, clap: 0.08, 'open-hat': 0.25, crash: -0.2, riser: 0, 'synth-bass': 0, 'synth-chord': -0.15, hook: 0.1,
  piano: 0.15, violin: -0.3, strings: -0.1, cello: 0.3, pizzicato: 0.2, timpani: -0.05,
  'finger-bass': 0, sizzle: 0.25, backbeat: 0.04, soar: -0.2, scratch: 0.4,
  clave: -0.35, 'conga-open': 0.3, 'conga-slap': 0.25, 'conga-heel': 0.2, cowbell: -0.2, maracas: 0.45, timbale: -0.3, brass: -0.12,
  boom: 0, crack: 0.04, sub: 0, keys: -0.12, flute: 0.2,
  bandoneon: 0.15, staccato: -0.2, scrape: 0.35, knock: -0.3,
};
/** Seconds a note takes to die away once damped. Bowed notes overlap into the next. */
export const RELEASE: Partial<Record<Instrument, number>> = { piano: 0.25, violin: 0.22, strings: 0.4, cello: 0.3, timpani: 0.3, 'synth-chord': 0.06, 'synth-bass': 0.04, soar: 0.16, brass: 0.07, sub: 0.07, keys: 0.3, flute: 0.14, bandoneon: 0.07 };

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

/** Dance kick: a deep note that drops fast, with a click on the front. */
function kick(): Float32Array<ArrayBuffer> {
  let phase = 0;
  return seconds(0.4, (t) => {
    phase += (TAU * (47 + 130 * Math.exp(-t * 32))) / RATE;
    return Math.min(1, t / 0.001) * (Math.sin(phase) * Math.exp(-t * 8) + 0.25 * Math.sin(TAU * 1500 * t) * Math.exp(-t * 220));
  });
}

/** Several hands, not quite together. */
function clap(): Float32Array<ArrayBuffer> {
  const hiss = noise(5);
  const high = highPass(900);
  const low = lowPass(4500);
  return seconds(0.3, (t) => {
    const hands = Math.exp(-t * 180) + (t > 0.01 ? Math.exp(-(t - 0.01) * 180) : 0) + (t > 0.021 ? Math.exp(-(t - 0.021) * 24) : 0);
    return Math.min(1, t / 0.0008) * low(high(hiss())) * hands * 1.6;
  });
}

function openHat(): Float32Array<ArrayBuffer> {
  const hiss = noise(6);
  const high = highPass(7500);
  return seconds(0.22, (t) => Math.min(1, t / 0.001) * high(hiss()) * Math.exp(-t * 17) * 1.4);
}

function crash(): Float32Array<ArrayBuffer> {
  const hiss = noise(7);
  const high = highPass(3500);
  return seconds(2.4, (t) => Math.min(1, t / 0.001) * high(hiss()) * (0.7 * Math.exp(-t * 9) + 0.45 * Math.exp(-t * 1.8)));
}

/** Noise that rises over the bar before the last chord. */
function riser(): Float32Array<ArrayBuffer> {
  const hiss = noise(8);
  const length = 1.9;
  let y = 0;
  return seconds(length, (t) => {
    const x = hiss();
    y += (0.03 + 0.5 * (t / length) ** 2) * (x - y);
    return (x - y) * (t / length) ** 2;
  });
}

/** Synth bass: a filtered sawtooth over a pure low note. The filter snaps shut on each note. */
function synthBass(pitch: number): Float32Array<ArrayBuffer> {
  const f = frequency(pitch);
  const buzz = saws(pitch, [0, 7]);
  let y = 0;
  let z = 0;
  return seconds(2.8, (t) => {
    const k = 1 - Math.exp((-TAU * (260 + 1500 * Math.exp(-t * 14))) / RATE);
    y += k * (buzz(t) - y);
    z += k * (y - z);
    return Math.min(1, t / 0.003) * (z * 0.75 + 0.7 * Math.sin(TAU * f * t)) * Math.exp(-t * 0.9);
  });
}

/** A wide, bright synth chord note. */
function synthChord(pitch: number): Float32Array<ArrayBuffer> {
  const buzz = saws(pitch, [-14, -5, 4, 13]);
  const low = lowPass(3200);
  return seconds(2.8, (t) => Math.min(1, t / 0.006) * low(buzz(t)) * (0.4 + 0.6 * Math.exp(-t * 3)) * Math.exp(-t * 0.5));
}

/** The pop tune: a plucky, bell-like lead. */
function hook(pitch: number): Float32Array<ArrayBuffer> {
  const f = frequency(pitch);
  const buzz = saws(pitch, [-6, 6]);
  let y = 0;
  return seconds(2.8, (t) => {
    y += (1 - Math.exp((-TAU * (900 + 5000 * Math.exp(-t * 11))) / RATE)) * (buzz(t) - y);
    const bell = Math.sin(TAU * f * t + 1.6 * Math.exp(-t * 9) * Math.sin(TAU * f * 2 * t));
    return Math.min(1, t / 0.003) * (0.45 * y + 0.7 * bell) * Math.exp(-t * 2.2);
  });
}

/** Piano: a struck string whose upper partials are slightly sharp and die first. */
function piano(pitch: number): Float32Array<ArrayBuffer> {
  const f = frequency(pitch);
  const knock = noise(pitch);
  const soft = lowPass(1200);
  const slow = 0.7 + Math.max(0, pitch - 45) * 0.03;
  const partials = [1, 0.55, 0.32, 0.2, 0.1, 0.06].map((level, i) => {
    const n = i + 1;
    // Each partial is worked out from its last two samples, which is much quicker than a sine every time.
    const turn = (TAU * f * n * Math.sqrt(1 + 0.0004 * n * n)) / RATE;
    const fade = Math.exp((-slow * (0.8 + n * 0.45)) / RATE);
    return { now: 0, next: level * (n * f < 9000 ? 1 : 0) * Math.sin(turn) * fade, a: 2 * Math.cos(turn) * fade, b: fade * fade };
  });
  return seconds(3.8, (t) => {
    let y = 0;
    for (const p of partials) {
      y += p.now;
      const after = p.a * p.next - p.b * p.now;
      p.now = p.next;
      p.next = after;
    }
    return Math.min(1, t / 0.002) * (y * 0.62 + soft(knock()) * 0.5 * Math.exp(-t * 90));
  });
}

/** A plucked double bass or cello: short, round and clear. */
function pizzicato(pitch: number): Float32Array<ArrayBuffer> {
  const f = frequency(pitch);
  const finger = noise(pitch + 20);
  const soft = lowPass(900);
  return seconds(1.2, (t) => {
    const y = Math.sin(TAU * f * t) * Math.exp(-t * 5) + 0.6 * Math.sin(TAU * f * 2 * t) * Math.exp(-t * 7.5) + 0.3 * Math.sin(TAU * f * 3 * t) * Math.exp(-t * 11) + 0.12 * Math.sin(TAU * f * 5 * t) * Math.exp(-t * 18);
    return Math.min(1, t / 0.002) * (y * 0.62 + soft(finger()) * Math.exp(-t * 80));
  });
}

function timpani(pitch: number): Float32Array<ArrayBuffer> {
  const f = frequency(pitch);
  const beater = noise(9);
  const soft = lowPass(700);
  const partials = [[1, 1, 2.2], [1.5, 0.55, 3], [1.99, 0.35, 4], [2.44, 0.2, 6]];
  return seconds(2.6, (t) => {
    let y = 0;
    for (const [n, level, decay] of partials) y += level * Math.exp(-t * decay) * Math.sin(TAU * f * n * t);
    return Math.min(1, t / 0.002) * (y * 0.5 + soft(beater()) * 1.4 * Math.exp(-t * 45));
  });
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
    case 'kick': return kick();
    case 'clap': return clap();
    case 'open-hat': return openHat();
    case 'crash': return crash();
    case 'riser': return riser();
    case 'synth-bass': return synthBass(pitch);
    case 'synth-chord': return synthChord(pitch);
    case 'hook': return hook(pitch);
    case 'piano': return piano(pitch);
    case 'violin': return bowed(pitch, [-4, 5], 0.05, 3800);
    case 'strings': return bowed(pitch, [-9, 0, 8], 0.09, 2000);
    case 'cello': return bowed(pitch, [-3, 4], 0.05, 1300);
    case 'pizzicato': return pizzicato(pitch);
    case 'timpani': return timpani(pitch);
    case 'finger-bass': return more.fingerBass(pitch);
    case 'sizzle': return more.sizzle();
    case 'backbeat': return more.backbeat();
    case 'soar': return bowed(pitch, [-13, -4, 5, 12], 0.03, 4200, 2.8);
    case 'scratch': return more.scratch(pitch);
    case 'clave': return more.clave();
    case 'conga-open': return more.congaOpen();
    case 'conga-slap': return more.congaSlap();
    case 'conga-heel': return more.congaHeel();
    case 'cowbell': return more.cowbell();
    case 'maracas': return more.maracas();
    case 'timbale': return more.timbale();
    case 'brass': return more.brass(pitch);
    case 'boom': return more.boom();
    case 'crack': return more.crack();
    case 'sub': return more.sub(pitch);
    case 'keys': return more.keys(pitch);
    case 'flute': return more.flute(pitch);
    case 'bandoneon': return more.bandoneon(pitch);
    case 'staccato': return more.staccato(pitch);
    case 'scrape': return more.scrape();
    case 'knock': return more.knock();
  }
}
