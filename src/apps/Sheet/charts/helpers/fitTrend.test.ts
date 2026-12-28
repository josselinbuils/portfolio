import { describe, expect, it } from 'vitest';

import { type TrendLine } from '../types';
import { fitTrend, getMovingAverage } from './fitTrend';

describe('fitTrend', () => {
  /** First set of the quartet of Anscombe, whose line is y = 3.0001 + 0.5001x. */
  const X = [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5];
  const Y = [8.04, 6.95, 7.58, 8.81, 8.33, 9.96, 7.24, 4.26, 10.84, 4.82, 5.68];

  function fit(
    getY: (x: number) => number,
    kind: TrendLine['kind'],
    options: { intercept?: number; order?: number; start?: number } = {},
  ) {
    const { intercept, order = 2, start = 1 } = options;

    return fitTrend(
      Array.from({ length: 8 }, (_, index) => ({
        x: start + index,
        y: getY(start + index),
      })),
      { intercept, kind, order },
    );
  }

  function expectCoefficients(
    trend: ReturnType<typeof fitTrend>,
    expected: number[],
  ) {
    expect(trend?.coefficients).toHaveLength(expected.length);
    expected.forEach((value, index) => {
      expect(trend?.coefficients[index]).toBeCloseTo(value, 6);
    });
  }

  it('finds the line of known data with its R²', () => {
    const trend = fitTrend(
      X.map((x, index) => ({ x, y: Y[index] })),
      { kind: 'linear', order: 2 },
    );

    expect(trend?.coefficients[0]).toBeCloseTo(3.00009, 5);
    expect(trend?.coefficients[1]).toBeCloseTo(0.50009, 5);
    expect(trend?.determination).toBeCloseTo(0.66654, 5);
    expect(trend?.getY(10)).toBeCloseTo(8.001, 3);
  });

  it('finds the curves that the points come from', () => {
    expectCoefficients(
      fit((x) => 3 * Math.exp(0.5 * x), 'exponential'),
      [3, 0.5],
    );
    expectCoefficients(
      fit((x) => 2 * Math.log(x) + 7, 'logarithmic'),
      [7, 2],
    );
    expectCoefficients(
      fit((x) => 4 * x ** 1.5, 'power'),
      [4, 1.5],
    );
    expect(fit((x) => 4 * x ** 1.5, 'power')?.getY(16)).toBeCloseTo(256);
  });

  it('keeps the precision of a polynomial of dates', () => {
    const start = 45_000;
    const trend = fit(
      (x) => 2 * (x - start) ** 3 - (x - start) + 5,
      'polynomial',
      {
        order: 3,
        start,
      },
    );

    expect(trend?.determination).toBeCloseTo(1, 10);
    expect(trend?.getY(start + 10)).toBeCloseTo(1995, 4);
    expectCoefficients(
      fit((x) => x ** 4 - 3 * x + 1, 'polynomial', { order: 4 }),
      [1, -3, 0, 0, 1],
    );
  });

  it('goes through the intercept of the file', () => {
    expectCoefficients(
      fit((x) => 2 * x + 1, 'linear', { intercept: 1 }),
      [1, 2],
    );
    expect(
      fit((x) => 2 * x + 1, 'polynomial', { intercept: 4 })?.getY(0),
    ).toBeCloseTo(4);
  });

  it('gives nothing when there is no such curve', () => {
    expect(fit((x) => x - 4, 'exponential')).toBeUndefined();
    expect(fit((x) => x, 'logarithmic', { start: 0 })).toBeUndefined();
    expect(
      fitTrend([{ x: 1, y: 1 }], { kind: 'linear', order: 2 }),
    ).toBeUndefined();
  });

  it('averages each point with the ones before it', () => {
    expect(
      getMovingAverage(
        [10, 40, 50, 20].map((y, x) => ({ x, y })),
        2,
      ),
    ).toEqual([
      { x: 1, y: 25 },
      { x: 2, y: 45 },
      { x: 3, y: 35 },
    ]);
  });
});
