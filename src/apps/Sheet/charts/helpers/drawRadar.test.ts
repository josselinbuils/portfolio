import { describe, expect, it } from 'vitest';

import { getRadarPoint } from './drawRadar';

describe('getRadarPoint', () => {
  it('turns clockwise from the top', () => {
    const points = [0, 1, 2, 3].map((index) => {
      const { x, y } = getRadarPoint({ x: 10, y: 20 }, 5, index, 4);

      return [Math.round(x), Math.round(y)];
    });

    expect(points).toEqual([
      [10, 15],
      [15, 20],
      [10, 25],
      [5, 20],
    ]);
  });
});
