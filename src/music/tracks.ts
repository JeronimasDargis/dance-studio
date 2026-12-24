import { CLASSICAL } from './classical';
import { JAZZ } from './jazz';
import { POP } from './pop';
import type { Track } from './score';

export const TRACKS: readonly Track[] = [JAZZ, POP, CLASSICAL];

const byId = new Map(TRACKS.map((t) => [t.id, t]));
export const TRACK_IDS: ReadonlySet<string> = new Set(byId.keys());

export function getTrack(id: string): Track {
  const track = byId.get(id);
  if (!track) throw new Error(`Unknown track: ${id}`);
  return track;
}
