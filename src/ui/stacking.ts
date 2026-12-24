export interface Box {
  /** The middle of the bottom edge, in pixels. */
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Pixels left between two labels. */
const GAP = 2;

/**
 * How far to raise each label so that none covers another. Earlier ones keep their place and later ones
 * move up, so pass the dancers at the front first: the ones behind them are higher on the screen already.
 */
export function stackLabels(boxes: readonly Box[]): number[] {
  const settled: Box[] = [];
  return boxes.map((box) => {
    let y = box.y;
    const beside = settled.filter((b) => Math.abs(b.x - box.x) < (b.width + box.width) / 2 + GAP);
    // From the lowest up, so that one pass finds the first space.
    for (const b of beside.sort((a, c) => c.y - a.y)) {
      if (y > b.y - b.height - GAP && y - box.height < b.y + GAP) y = b.y - b.height - GAP;
    }
    settled.push({ ...box, y });
    return box.y - y;
  });
}
