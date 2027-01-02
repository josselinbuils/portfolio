import { describe, expect, it } from 'vitest';

import { interpolate } from './interpolate';

describe('interpolate', () => {
  it('should find what is between two points', () => {
    expect(
      interpolate(
        [
          [0, 10],
          [10, 20],
          [20, 0],
        ],
        15,
      ),
    ).toBeCloseTo(10);
  });

  it('should take the points from the last one to the first one', () => {
    expect(
      interpolate(
        [
          [20, 0],
          [10, 20],
          [0, 10],
        ],
        5,
      ),
    ).toBeCloseTo(15);
  });
});
