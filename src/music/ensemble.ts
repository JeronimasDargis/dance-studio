import { frequency, highPass, lowPass, noise, RATE, saws, seconds, TAU } from './waves';

type Sound = Float32Array<ArrayBuffer>;

/** The instruments of the disco, salsa, hip-hop and tango bands. */

// Disco

/** Electric bass played with the fingers: a round note with a bright, quick pluck. */
export function fingerBass(pitch: number): Sound {
  const f = frequency(pitch);
  const partials = [1, 0.7, 0.45, 0.32, 0.2, 0.13, 0.08].map((level, i) => [i + 1, level, 1.6 + i * 2.6]);
  return seconds(2.8, (t) => {
    let y = 0;
    for (const [n, level, decay] of partials) y += level * Math.exp(-t * decay) * Math.sin(TAU * f * n * t);
    return Math.min(1, t / 0.003) * (y * 0.6 + 0.12 * Math.sin(TAU * 1900 * t) * Math.exp(-t * 130));
  });
}

/** An open hi-hat pressed shut again: the "tss" between disco's beats. */
export function sizzle(): Sound {
  const hiss = noise(11);
  const high = highPass(5500);
  const shut = 0.19;
  return seconds(0.26, (t) => {
    const ring = Math.sin(TAU * 6230 * t) + Math.sin(TAU * 7710 * t + 1) + Math.sin(TAU * 9170 * t + 2);
    return Math.min(1, t / 0.002) * (high(hiss()) * 1.1 + ring * 0.12) * Math.exp(-t * 5) * (t < shut ? 1 : Math.exp(-(t - shut) * 110));
  });
}

/** A fat snare with a hand clap on top. */
export function backbeat(): Sound {
  const hiss = noise(12);
  const high = highPass(700);
  const low = lowPass(6000);
  return seconds(0.34, (t) => {
    const hands = 0.5 * Math.exp(-t * 150) + (t > 0.012 ? Math.exp(-(t - 0.012) * 17) : 0);
    return Math.min(1, t / 0.0008) * (low(high(hiss())) * hands + 0.5 * Math.sin(TAU * 205 * t) * Math.exp(-t * 24));
  });
}

/** One string of a guitar, plucked and choked at once. */
export function scratch(pitch: number): Sound {
  const pick = noise(pitch + 40);
  // Half a sample short, because the averaging below adds that much.
  const string = Float32Array.from({ length: Math.round(RATE / frequency(pitch) - 0.5) }, pick);
  const thin = highPass(350);
  let last = 0;
  return seconds(0.3, (t, i) => {
    const at = i % string.length;
    const now = string[at];
    string[at] = 0.5 * (now + last) * 0.992;
    last = now;
    return Math.min(1, t / 0.001) * thin(now) * Math.exp(-t * 13);
  });
}

// Salsa

/** Two hardwood sticks. */
export function clave(): Sound {
  return seconds(0.16, (t) => Math.min(1, t / 0.0005) * (Math.sin(TAU * 2480 * t) * Math.exp(-t * 42) + 0.3 * Math.sin(TAU * 3950 * t) * Math.exp(-t * 90)));
}

/** A drum skin: a note that falls a little as it dies, with a slap of noise on the front. */
function skin(pitch: number, bend: number, decay: number, slap: number, bright: number, seed: number, length: number): Sound {
  const hiss = noise(seed);
  const low = lowPass(bright);
  const high = highPass(300);
  let phase = 0;
  return seconds(length, (t) => {
    phase += (TAU * pitch * (1 + bend * Math.exp(-t * 40))) / RATE;
    const body = Math.sin(phase) * Math.exp(-t * decay) + 0.3 * Math.sin(phase * 1.59) * Math.exp(-t * decay * 2.2);
    return Math.min(1, t / 0.001) * (body * 0.9 + high(low(hiss())) * slap * Math.exp(-t * 75));
  });
}
export const congaOpen = (): Sound => skin(207, 0.12, 8, 0.7, 3000, 13, 0.5);
export const congaSlap = (): Sound => skin(330, 0.25, 34, 2.2, 6000, 14, 0.18);
export const congaHeel = (): Sound => skin(150, 0.1, 30, 0.5, 1200, 15, 0.18);
export const timbale = (): Sound => skin(395, 0.08, 11, 1.2, 7000, 16, 0.42);

/** Two clashing notes from one piece of metal. */
export function cowbell(): Sound {
  const low = lowPass(5200);
  const square = (f: number, t: number) => Math.sin(TAU * f * t) + Math.sin(TAU * f * 3 * t) / 3 + Math.sin(TAU * f * 5 * t) / 5;
  return seconds(0.34, (t) => Math.min(1, t / 0.0008) * low(square(587, t) * 0.6 + square(871, t) * 0.7) * (0.7 * Math.exp(-t * 45) + 0.4 * Math.exp(-t * 13)));
}

/** Seeds thrown forward in a gourd: a very short swell. */
export function maracas(): Sound {
  const hiss = noise(17);
  const high = highPass(5000);
  return seconds(0.09, (t) => high(hiss()) * Math.min(1, t / 0.014) * Math.exp(-Math.max(0, t - 0.014) * 55) * 1.5);
}

/** Trumpets and trombones: the tone opens up as the breath arrives. */
export function brass(pitch: number): Sound {
  const horns = saws(pitch, [-7, 0, 8], (t) => -0.02 * Math.exp(-t * 60) + 0.004 * Math.min(1, t / 0.4) * Math.sin(TAU * 5.6 * t));
  const thin = highPass(frequency(pitch) * 0.5);
  let y = 0;
  let z = 0;
  return seconds(3.4, (t) => {
    const k = 1 - Math.exp((-TAU * (700 + 3600 * Math.min(1, t / 0.03) * (0.6 + 0.4 * Math.exp(-t * 5)))) / RATE);
    y += k * (horns(t) - y);
    z += k * (y - z);
    return thin(z) * Math.min(1, t / 0.014) * (0.75 + 0.25 * Math.exp(-t * 9));
  });
}

// Hip-hop

/** A deep, soft kick that rings on. */
export function boom(): Sound {
  const knuckle = noise(18);
  const soft = lowPass(1400);
  let phase = 0;
  return seconds(0.6, (t) => {
    phase += (TAU * (50 + 95 * Math.exp(-t * 26))) / RATE;
    return Math.min(1, t / 0.0015) * (Math.tanh(1.5 * Math.sin(phase) * Math.exp(-t * 5.5)) * 0.95 + soft(knuckle()) * 0.7 * Math.exp(-t * 130));
  });
}

/** A dry, dusty snare. */
export function crack(): Sound {
  const hiss = noise(19);
  const high = highPass(450);
  const low = lowPass(4200);
  return seconds(0.3, (t) => Math.min(1, t / 0.0008) * (low(high(hiss())) * 1.3 * Math.exp(-t * 19) + 0.6 * Math.sin(TAU * (178 + 60 * Math.exp(-t * 60)) * t) * Math.exp(-t * 26)));
}

/** Very low bass, pushed until it has enough edge for a small speaker. */
export function sub(pitch: number): Sound {
  const f = frequency(pitch);
  return seconds(3.4, (t) => {
    const y = Math.sin(TAU * f * t) + 0.45 * Math.sin(TAU * f * 2 * t) + 0.2 * Math.sin(TAU * f * 3 * t) * Math.exp(-t * 2);
    return Math.min(1, t / 0.006) * Math.tanh(1.3 * y) * 0.85 * Math.exp(-t * 0.8);
  });
}

/** Electric piano: a mellow tone with a tine chiming on the front. */
export function keys(pitch: number): Sound {
  const f = frequency(pitch);
  return seconds(3.8, (t) => {
    const growl = 1.1 * Math.exp(-t * 3.2) + 0.15;
    const body = Math.sin(TAU * f * t + growl * Math.sin(TAU * f * t));
    const tine = 0.16 * Math.sin(TAU * f * 7.02 * t) * Math.exp(-t * 16);
    const sway = 1 - 0.14 * (0.5 - 0.5 * Math.cos(TAU * 3.4 * t));
    return Math.min(1, t / 0.004) * sway * (body * 0.85 + tine) * Math.exp(-t * 1.05);
  });
}

/** A breathy flute. */
export function flute(pitch: number): Sound {
  const f = frequency(pitch);
  const breath = noise(pitch + 60);
  const low = lowPass(f * 2.5);
  const high = highPass(f);
  let phase = 0;
  return seconds(3.4, (t) => {
    phase += (TAU * f * (1 + 0.005 * Math.min(1, t / 0.5) * Math.sin(TAU * 4.8 * t))) / RATE;
    const tone = Math.sin(phase) + 0.22 * Math.sin(phase * 2) + 0.07 * Math.sin(phase * 3);
    return Math.min(1, t / 0.045) * (tone * 0.8 + high(low(breath())) * (0.14 + 0.5 * Math.exp(-t * 28)));
  });
}

// Tango

/** Bandoneon: two free reeds an octave apart, squeezed hard at the start of each note. */
export function bandoneon(pitch: number): Sound {
  const f = frequency(pitch);
  const reed = saws(pitch, [0]);
  const upper = saws(pitch + 12, [2]);
  const low = lowPass(3000);
  const lower = lowPass(5200);
  const thin = highPass(260);
  return seconds(3.4, (t) => {
    // Taking some of the pure note out leaves the hollow, nasal sound of a reed.
    const y = reed(t) + 0.55 * upper(t) - 0.3 * Math.sin(TAU * f * t);
    return thin(lower(low(y))) * Math.min(1, t / 0.012) * (0.72 + 0.45 * Math.exp(-t * 7));
  });
}

/** Violins and cellos struck short with the heel of the bow. */
export function staccato(pitch: number): Sound {
  const strings = saws(pitch, [-9, 0, 8]);
  const rosin = noise(pitch + 80);
  const low = lowPass(3400);
  const grit = highPass(1800);
  return seconds(0.5, (t) => Math.min(1, t / 0.006) * (low(strings(t)) * Math.exp(-t * 9) + 0.35 * grit(rosin()) * Math.exp(-t * 60)));
}

/** The bow dragged behind the bridge, a tango player's scraper. */
export function scrape(): Sound {
  const hiss = noise(20);
  const high = highPass(1800);
  const low = lowPass(5500);
  return seconds(0.2, (t) => low(high(hiss())) * (0.25 + 0.75 * Math.max(0, Math.sin(TAU * 62 * t)) ** 3) * Math.sin(Math.PI * Math.min(1, t / 0.2) ** 0.6) * 1.8);
}

/** Knuckles on the body of a double bass. */
export const knock = (): Sound => skin(172, 0.3, 26, 1.1, 2200, 21, 0.24);
