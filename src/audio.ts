const MUTE_KEY = 'dance-studio-muted';

/** A plain ticking beat, made in the browser. Louder and higher on the first beat of four. */
class Beat {
  private context?: AudioContext;
  muted = readMuted();

  /** Browsers only allow sound after a click or key press, so call this from one. */
  wake(): void {
    this.context ??= new AudioContext();
    void this.context.resume();
  }

  tick(accent: boolean): void {
    const ctx = this.context;
    if (this.muted || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const tone = ctx.createOscillator();
    const volume = ctx.createGain();
    tone.type = 'triangle';
    tone.frequency.setValueAtTime(accent ? 880 : 587, now);
    tone.frequency.exponentialRampToValueAtTime(accent ? 440 : 294, now + 0.06);
    volume.gain.setValueAtTime(accent ? 0.3 : 0.17, now);
    volume.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    tone.connect(volume).connect(ctx.destination);
    tone.start(now);
    tone.stop(now + 0.12);
  }

  toggle(): void {
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_KEY, String(this.muted));
    } catch {
      // Private browsing: the choice lasts until the page closes.
    }
  }
}

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === 'true';
  } catch {
    return false;
  }
}

export const beat = new Beat();
