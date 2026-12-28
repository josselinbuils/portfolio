import { describe, expect, it } from 'vitest';

import { splitByBands } from './splitByBands';

describe('splitByBands', () => {
  const LIMITS = [0, 10, 20, 30];

  it('cuts a slope along the limits', () => {
    const square = [
      { value: 5, x: 0, y: 0 },
      { value: 25, x: 20, y: 0 },
      { value: 25, x: 20, y: 1 },
      { value: 5, x: 0, y: 1 },
    ];

    expect(
      splitByBands(square, LIMITS).map(({ band, points }) => [
        band,
        Math.min(...points.map(({ x }) => x)),
        Math.max(...points.map(({ x }) => x)),
      ]),
    ).toEqual([
      [0, 0, 5],
      [1, 5, 15],
      [2, 15, 20],
    ]);
  });

  it('puts a flat shape in a single band', () => {
    const getBands = (value: number) =>
      splitByBands(
        [
          { value, x: 0, y: 0 },
          { value, x: 1, y: 0 },
          { value, x: 0, y: 1 },
        ],
        LIMITS,
      ).map(({ band }) => band);

    expect([0, 5, 10, 25, 30].map(getBands)).toEqual([[0], [0], [1], [2], [2]]);
  });
});
