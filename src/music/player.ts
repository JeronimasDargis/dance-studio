import { Band } from './band';
import { follow } from './clock';
import { beatsPerSecond, type Note, type Track } from './score';

const MUTE_KEY = 'dance-studio-muted';
const VOLUME_KEY = 'dance-studio-volume';
/** How far ahead notes are handed to the browser, in seconds. Covers a slow frame. */
const LOOK_AHEAD = 0.6;
/** Beats of quiet before the first click, so it is never cut off. */
const RUN_UP = 0.3;
/** Seconds to wait for sound to start or restart before dancing without it. */
const PATIENCE = 0.6;

/** Owns the browser's audio, the volume and the mute setting. */
class Player {
  muted = read(MUTE_KEY) === 'true';
  volume = clamp(Number(read(VOLUME_KEY) ?? 0.7), 0.7);
  private context?: AudioContext;
  private master?: GainNode;
  private band?: Band;
  private current?: Tune;

  /** Browsers only allow sound after a click or key press, so call this from one. */
  wake(): void {
    try {
      if (!this.context) {
        this.context = new AudioContext({ latencyHint: 'interactive' });
        this.master = this.context.createGain();
        this.master.gain.value = this.level;
        this.master.connect(this.context.destination);
        this.band = new Band(this.context, this.master);
      }
      this.context.resume().catch(() => undefined);
    } catch {
      // No audio on this device: the dance keeps its own time instead.
    }
  }

  /** Starts a tune, written for a track, and returns the clock the dance should follow. */
  play(track: Track, notes: readonly Note[]): Tune {
    this.current?.stop();
    for (const note of notes) if (note.beat < 2) this.band?.prepare(note);
    this.current = new Tune(track, notes, this.context, this.band, (tune) => {
      // Rest the audio hardware once nothing is playing.
      if (this.current === tune) void this.context?.suspend().catch(() => undefined);
    });
    return this.current;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    write(MUTE_KEY, String(muted));
    this.applyLevel();
  }

  setVolume(volume: number): void {
    this.volume = clamp(volume, this.volume);
    write(VOLUME_KEY, String(this.volume));
    this.applyLevel();
  }

  private get level(): number {
    // Squared, because ears hear loudness unevenly.
    return this.muted ? 0 : this.volume ** 2;
  }

  private applyLevel(): void {
    if (this.context && this.master) this.master.gain.setTargetAtTime(this.level, this.context.currentTime, 0.02);
  }
}

/** One performance's music, and the single clock for both the music and the dance. */
export class Tune {
  private position = -RUN_UP;
  /** Audio time at which beat 0 sounds. Null until sound is running. */
  private origin: number | null = null;
  private next = 0;
  /** Notes whose sounds are made. The rest are made one a frame during the count-in, so nothing stalls. */
  private prepared = 0;
  private paused = false;
  private stopped = false;
  private silentFor = 0;
  private lastAudio = -1;
  private channel?: GainNode;
  /** Beats per second. */
  private readonly pace: number;

  constructor(
    private readonly track: Track,
    private readonly notes: readonly Note[],
    private readonly ctx: AudioContext | undefined,
    private readonly band: Band | undefined,
    private readonly onSilent: (tune: Tune) => void,
  ) {
    this.pace = beatsPerSecond(track);
  }

  /** Moves on by one frame and returns the beat to draw. It starts a little below 0. */
  advance(seconds: number): number {
    if (this.paused || this.stopped) return this.position;
    while (this.band && this.prepared < this.notes.length && !this.band.prepare(this.notes[this.prepared++]));
    const step = seconds * this.pace;
    if (!this.soundRunning(seconds)) {
      // Sound can take a moment to start. After that, carry on without it rather than freeze.
      if (this.silentFor > PATIENCE || !this.ctx) {
        this.position = follow(this.position, step, null);
        this.origin = null;
      }
      return this.position;
    }
    const ctx = this.ctx!;
    const latency = ctx.outputLatency || ctx.baseLatency || 0;
    if (this.origin === null) {
      // At the start, allow for slow speakers so the first click is not cut off. Otherwise join in
      // where the dance has got to.
      if (this.next === 0 && this.position <= 0) this.position = -RUN_UP - latency * this.pace;
      this.origin = ctx.currentTime - latency - this.position / this.pace;
      this.channel?.disconnect();
      this.channel = this.band!.channel(this.track.echo);
      const audible = (ctx.currentTime - this.origin) * this.pace;
      this.next = this.notes.findIndex((n) => n.beat >= audible);
      if (this.next < 0) this.next = this.notes.length;
    }
    this.position = follow(this.position, step, (ctx.currentTime - latency - this.origin) * this.pace);
    this.schedule(ctx);
    return this.position;
  }

  pause(): void {
    if (this.stopped) return;
    this.paused = true;
    // Suspending freezes the audio clock and every note already queued, so nothing slips.
    void this.ctx?.suspend().catch(() => undefined);
  }

  resume(): void {
    if (this.stopped) return;
    this.paused = false;
    this.silentFor = 0;
    void this.ctx?.resume().catch(() => undefined);
  }

  /** Ends the music, fading over the given seconds. */
  stop(fade = 0.15): void {
    if (this.stopped) return;
    this.stopped = true;
    const { ctx, channel } = this;
    if (!ctx) return;
    if (this.paused) channel?.disconnect();
    channel?.gain.setTargetAtTime(0, ctx.currentTime, fade / 4);
    setTimeout(() => {
      channel?.disconnect();
      this.onSilent(this);
    }, fade * 1000 + 150);
  }

  private soundRunning(seconds: number): boolean {
    const time = this.ctx?.state === 'running' ? this.ctx.currentTime : this.lastAudio;
    if (this.ctx?.state === 'running' && time !== this.lastAudio) {
      this.silentFor = 0;
      this.lastAudio = time;
      return true;
    }
    this.silentFor += seconds;
    // The audio clock ticks in steps, so an unchanged reading for a frame or two is normal.
    return this.ctx?.state === 'running' && this.origin !== null && this.silentFor < 0.1;
  }

  private schedule(ctx: AudioContext): void {
    const until = (ctx.currentTime + LOOK_AHEAD - this.origin!) * this.pace;
    for (; this.next < this.notes.length && this.notes[this.next].beat < until; this.next++) {
      const note = this.notes[this.next];
      this.band!.play(note, Math.max(ctx.currentTime, this.origin! + note.beat / this.pace), this.channel!, this.pace);
    }
  }
}

function clamp(value: number, fallback: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback;
}
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private browsing: the setting lasts until the page closes.
  }
}

export const player = new Player();
