import { describe, expect, it } from 'vitest';

import { type Point2 } from '../types/Feature';
import { canClose, getSplineControls } from './spline';

describe('getSplineControls', () => {
  const POINTS: Point2[] = [
    [0, 0],
    [10, 8],
    [22, 5],
    [30, 15],
  ];

  /** Speed and acceleration at both ends of each part, along its length. */
  const getDerivatives = (points: Point2[], isClosed: boolean) =>
    getSplineControls(points, isClosed).map(([first, second], index) => {
      const start = points[index];
      const end = points[(index + 1) % points.length];
      const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
      const derive = (a: Point2, b: Point2) =>
        a.map((value, axis) => (3 * (b[axis] - value)) / length);
      const deriveTwice = (a: Point2, b: Point2, c: Point2) =>
        a.map(
          (value, axis) => (6 * (value - 2 * b[axis] + c[axis])) / length ** 2,
        );
      return {
        end: [...derive(second, end), ...deriveTwice(first, second, end)],
        start: [...derive(start, first), ...deriveTwice(start, first, second)],
      };
    });

  it.each([
    ['open', false],
    ['closed', true],
  ])(
    'has the same direction and curvature around each point when %s',
    (_, isClosed) => {
      const parts = getDerivatives(POINTS, isClosed);

      expect(parts).toHaveLength(isClosed ? 4 : 3);
      parts.slice(isClosed ? 0 : 1).forEach(({ start }, index) => {
        const { end } = parts.at(isClosed ? index - 1 : index)!;

        start.forEach((value, position) => {
          expect(value).toBeCloseTo(end[position], 9);
        });
      });
    },
  );

  it('is straight along a line', () => {
    const controls = getSplineControls([
      [0, 0],
      [3, 0],
      [9, 0],
    ]);
    expect(controls.flat().every(([, y]) => y === 0)).toBe(true);
    expect(controls[0][0][0]).toBeCloseTo(1, 9);
    expect(controls[1][1][0]).toBeCloseTo(7, 9);
  });

  it('needs three points to be closed', () => {
    expect(canClose(POINTS.slice(0, 2))).toBe(false);
    expect(canClose(POINTS.slice(0, 3))).toBe(true);
  });
});
