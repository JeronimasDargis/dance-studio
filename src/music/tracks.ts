import { CLASSICAL } from './classical';
import { DISCO } from './disco';
import { HIP_HOP } from './hipHop';
import { JAZZ } from './jazz';
import { POP } from './pop';
import { SALSA } from './salsa';
import type { Track } from './score';
import { TANGO } from './tango';

export const TRACKS: readonly Track[] = [JAZZ, POP, CLASSICAL, DISCO, SALSA, HIP_HOP, TANGO];

const byId = new Map(TRACKS.map((t) => [t.id, t]));
export const TRACK_IDS: ReadonlySet<string> = new Set(byId.keys());

export function getTrack(id: string): Track {
  const track = byId.get(id);
  if (!track) throw new Error(`Unknown track: ${id}`);
  return track;
}
