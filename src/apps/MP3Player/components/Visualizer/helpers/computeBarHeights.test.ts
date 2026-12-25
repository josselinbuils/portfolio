import { describe, expect, it } from 'vitest';

import { BAR_COUNT, computeBarHeights } from './computeBarHeights';

describe('computeBarHeights', () => {
  const peaks = Array.from({ length: 101 }, (_, index) => index);

  it('ends with the last peak played', () => {
    const heights = computeBarHeights(peaks, 0.5);

    expect(heights).toHaveLength(BAR_COUNT);
    expect(heights.at(-1)).toBeCloseTo(8 + 0.49 * 92);
  });

  it('moves without waiting for the next peak', () => {
    const [before, between, after] = [0.5, 0.505, 0.51].map(
      (progress) => computeBarHeights(peaks, progress).at(-1) ?? 0,
    );

    expect(between).toBeCloseTo((before + after) / 2);
    expect(after).toBeGreaterThan(before);
  });

  it('shows the lowest bars without a music', () => {
    expect(new Set(computeBarHeights([], 0))).toEqual(new Set([8]));
  });
});
