import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/rng';
import { stackLabels, type Box } from '../src/ui/stacking';

const label = (x: number, y: number): Box => ({ x, y, width: 60, height: 20 });

describe('labels over the dancers', () => {
  it('stay where they are when nothing is in the way', () => {
    expect(stackLabels([label(0, 100), label(100, 100), label(0, 60)])).toEqual([0, 0, 0]);
  });

  it('move up just clear of the ones in front', () => {
    expect(stackLabels([label(0, 100), label(10, 95), label(20, 90)])).toEqual([0, 17, 34]);
  });

  it('never cover each other, even with fifteen crowded together', () => {
    const rng = createRng(3);
    for (let round = 0; round < 500; round++) {
      const boxes = Array.from({ length: 15 }, () => label(rng() * 300, 200 - rng() * 80));
      const lifts = stackLabels(boxes);
      const placed = boxes.map((b, i) => ({ ...b, y: b.y - lifts[i] }));
      placed.forEach((a, i) => placed.slice(0, i).forEach((b) => {
        expect(Math.abs(a.x - b.x) >= 60 || Math.abs(a.y - b.y) >= 20).toBe(true);
      }));
      expect(Math.min(...lifts)).toBeGreaterThanOrEqual(0);
    }
  });
});
