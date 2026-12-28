import { describe, expect, it } from 'vitest';

import { squarify } from './squarify';

describe('squarify', () => {
  const AREA = { height: 4, width: 6, x: 0, y: 0 };

  it('places the example of the paper that describes the method', () => {
    const tiles = squarify([6, 6, 4, 3, 2, 2, 1], AREA);

    expect(
      tiles
        .slice(0, 4)
        .map(({ height, width, x, y }) =>
          [x, y, width, height].map((size) => Number(size.toFixed(3))),
        ),
    ).toEqual([
      [0, 0, 3, 2],
      [0, 2, 3, 2],
      [3, 0, 1.714, 2.333],
      [4.714, 0, 1.286, 2.333],
    ]);
    expect(
      tiles.map(({ height, width }) => Math.round(height * width)),
    ).toEqual([6, 6, 4, 3, 2, 2, 1]);
  });

  it('keeps one tile per value, whatever they are', () => {
    expect(squarify([], AREA)).toEqual([]);
    expect(squarify([5], AREA)).toEqual([AREA]);
    expect(
      squarify([1e9, 1, 1], AREA).every(({ height, width }) =>
        Number.isFinite(height * width),
      ),
    ).toBe(true);
  });
});
