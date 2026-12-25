import { createRng } from '../core/rng';
import { MIX, PAN, RELEASE, synthesise } from './instruments';
import type { Note } from './score';
import { RATE } from './waves';

/** Seconds a damped note takes to die away, unless its instrument says otherwise. */
const DAMP = 0.09;

/** Plays notes into a Web Audio context. Works the same live or rendered offline. */
export class Band {
  private readonly sounds = new Map<string, AudioBuffer>();
  private readonly output: GainNode;
  private readonly room: ConvolverNode;

  constructor(
    private readonly ctx: BaseAudioContext,
    destination: AudioNode,
  ) {
    // Gentle limiting, so a busy bar never distorts.
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.knee.value = 8;
    limiter.ratio.value = 6;
    limiter.attack.value = 0.004;
    limiter.release.value = 0.16;
    this.output = ctx.createGain();
    this.output.gain.value = 1.15;
    this.output.connect(limiter).connect(destination);
    this.room = ctx.createConvolver();
    this.room.buffer = roomSound(ctx);
    const wet = ctx.createGain();
    wet.gain.value = 0.2;
    this.room.connect(wet).connect(this.output);
  }

  /** Makes a note's sound ahead of time. Returns false if it was already made. */
  prepare(note: Note): boolean {
    const before = this.sounds.size;
    this.sound(note);
    return this.sounds.size > before;
  }

  /** A fresh channel for one performance. Fading it out silences everything played into it. */
  channel(echo = 1): GainNode {
    const channel = this.ctx.createGain();
    const send = this.ctx.createGain();
    send.gain.value = echo;
    channel.connect(this.output);
    channel.connect(send).connect(this.room);
    return channel;
  }

  /** @param pace beats per second, which sets how long notes last */
  play(note: Note, when: number, channel: AudioNode, pace: number): void {
    const source = this.ctx.createBufferSource();
    source.buffer = this.sound(note);
    const volume = this.ctx.createGain();
    const level = note.volume * MIX[note.instrument];
    volume.gain.setValueAtTime(level, when);
    const off = when + (note.length ?? 0) / pace;
    const release = RELEASE[note.instrument] ?? DAMP;
    if (note.length !== undefined) {
      volume.gain.setValueAtTime(level, off);
      volume.gain.exponentialRampToValueAtTime(level * 0.001, off + release);
    }
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = PAN[note.instrument];
    source.connect(volume).connect(pan).connect(channel);
    source.start(when);
    if (note.length !== undefined) source.stop(off + release);
  }

  private sound(note: Note): AudioBuffer {
    const key = `${note.instrument}-${note.pitch ?? ''}`;
    let buffer = this.sounds.get(key);
    if (!buffer) {
      const samples = synthesise(note.instrument, note.pitch);
      buffer = this.ctx.createBuffer(1, samples.length, RATE);
      buffer.copyToChannel(samples, 0);
      this.sounds.set(key, buffer);
    }
    return buffer;
  }
}

/** The echo of a small wooden room. */
function roomSound(ctx: BaseAudioContext): AudioBuffer {
  const length = Math.round(ctx.sampleRate * 0.9);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let side = 0; side < 2; side++) {
    const rng = createRng(50 + side);
    const data = buffer.getChannelData(side);
    let soft = 0;
    for (let i = 0; i < length; i++) {
      const t = i / ctx.sampleRate;
      soft += 0.35 * ((rng() * 2 - 1) * Math.exp(-t * 7.5) - soft);
      data[i] = soft;
    }
  }
  return buffer;
}
