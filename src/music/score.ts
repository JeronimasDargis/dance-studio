/**
 * What every track is made of, as plain data. Pure, so it can be tested and rendered without a
 * browser. One bar is four beats, the length of most moves, so bars and moves line up.
 */
export type Instrument =
  // Shared and jazz
  | 'ride' | 'hat' | 'brush' | 'snare' | 'stick' | 'bass' | 'vibes'
  // Pop
  | 'kick' | 'clap' | 'open-hat' | 'crash' | 'riser' | 'synth-bass' | 'synth-chord' | 'hook'
  // Classical
  | 'piano' | 'violin' | 'strings' | 'cello' | 'pizzicato' | 'timpani'
  // Disco
  | 'finger-bass' | 'sizzle' | 'backbeat' | 'soar' | 'scratch'
  // Salsa
  | 'clave' | 'conga-open' | 'conga-slap' | 'conga-heel' | 'cowbell' | 'maracas' | 'timbale' | 'brass'
  // Hip-hop
  | 'boom' | 'crack' | 'sub' | 'keys' | 'flute'
  // Tango
  | 'bandoneon' | 'staccato' | 'scrape' | 'knock';

export interface Note {
  /** Beat it sounds on. Beat 0 is the first click of the count-in. */
  beat: number;
  instrument: Instrument;
  /** MIDI note number, for instruments that play a tune. */
  pitch?: number;
  /** Length in beats before it is damped, for instruments that play a tune. */
  length?: number;
  /** 0 to 1. */
  volume: number;
}

export const BEATS_PER_BAR = 4;
/** Beats from the end of the last move to the final chord: one bar to build up to it. */
export const RESOLVE = BEATS_PER_BAR;

/** Adds a note at a beat counted from wherever the writer is up to. */
export type Add = (beat: number, instrument: Instrument, volume: number, rest?: Partial<Note>) => void;

export interface Track {
  id: string;
  name: string;
  /** One plain sentence for the choreography menu. */
  description: string;
  bpm: number;
  /** Bars before it repeats. The last leads back into the first. */
  bars: number;
  /** How much of the room's echo to hear, where 1 is a small wooden room. */
  echo: number;
  /** One click of the count-in. */
  count(add: Add, beat: number): void;
  /** One bar. The same bar must always come out the same, so it loops cleanly. */
  bar(add: Add, bar: number): void;
  /** The build over the last bar, then the final chord on beat `RESOLVE`, left to ring. */
  finish(add: Add): void;
}

export const beatsPerSecond = (track: Track) => track.bpm / 60;

/**
 * The whole tune for one performance: a count-in, the track round and round, then a bar that
 * builds up to a last chord, struck as the dancers hit their ending.
 *
 * @param countIn beats before the first move
 * @param end beat at which the last move is over
 * @param startBar where in the track to begin, for variety
 */
export function arrange(track: Track, countIn: number, end: number, startBar = 0): Note[] {
  const notes: Note[] = [];
  const from = (at: number): Add => (beat, instrument, volume, rest = {}) => notes.push({ beat: at + beat, instrument, volume, ...rest });
  for (let beat = 0; beat < countIn; beat++) track.count(from(beat), beat);
  let bar = startBar;
  for (let at = countIn; at < end; at += BEATS_PER_BAR) track.bar(from(at), bar++ % track.bars);
  track.finish(from(end));
  return notes.sort((a, b) => a.beat - b.beat);
}
