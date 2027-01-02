import { describe, expect, it } from 'vitest';

import { getScale } from './getScale';

describe('getScale', () => {
  it('uses round values', () => {
    expect(getScale([1200, 7210], true)).toEqual({
      max: 10_000,
      min: 0,
      ticks: [0, 5000, 10_000],
    });
    expect(getScale([221, 236], false)).toEqual({
      max: 240,
      min: 220,
      ticks: [220, 225, 230, 235, 240],
    });
  });

  it('accepts values that are all the same', () => {
    for (const values of [[0], [230, 230]]) {
      const { max, min } = getScale(values, false);

      expect(max).toBeGreaterThan(min);
      expect(min).toBeLessThanOrEqual(values[0]);
      expect(max).toBeGreaterThanOrEqual(values[0]);
    }
  });
});
