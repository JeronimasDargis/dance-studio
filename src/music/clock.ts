/**
 * Moves the dance's position on by one frame while following the music.
 *
 * Audio clocks advance in small steps, so copying one directly makes movement judder. Instead the
 * position moves by the frame's own length and is nudged towards the music. If the two are far
 * apart, after a stall for example, it jumps straight to the music.
 *
 * @param position current beat
 * @param step beats this frame should add
 * @param heard beat now coming out of the speakers, or null when there is no music to follow
 */
export function follow(position: number, step: number, heard: number | null): number {
  const next = position + step;
  if (heard === null) return next;
  const error = heard - next;
  if (error > 0.25) return heard;
  // Never step backwards: slow down and let the music catch up.
  return Math.max(position, next + error * 0.12);
}
