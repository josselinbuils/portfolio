import { describe, expect, it } from 'vitest';

import { type Point2 } from '../types/Feature';
import { findCrossings } from './pathCrossings';
import { getPathPoint, type Path } from './paths';
import { getSplinePaths } from './sketchEntities';

describe('findCrossings', () => {
  const circle = (x: number, radius: number): Path => ({
    center: [x, 0],
    radius,
    start: 0,
    sweep: 2 * Math.PI,
  });
  const line = (...points: Point2[]): Path => points;
  const [curve] = getSplinePaths({
    points: [
      [0, 0],
      [10, 0],
      [12, 8],
    ],
    type: 'spline',
  });

  function getPoints(path: Path, other: Path): Point2[] {
    return findCrossings(path, other).map(([ratio, otherRatio]) => {
      const point = getPathPoint(path, ratio);

      getPathPoint(other, otherRatio).forEach((value, axis) => {
        expect(value).toBeCloseTo(point[axis], 3);
      });
      return point;
    });
  }

  it('finds where lines and circles cross, within their ends', () => {
    expect(getPoints(line([0, -5], [0, 5]), line([-5, 1], [5, 1]))).toEqual([
      [0, 1],
    ]);
    expect(getPoints(line([0, -5], [0, 0]), line([-5, 1], [5, 1]))).toEqual([]);
    expect(getPoints(circle(0, 5), line([-9, 3], [9, 3]))).toHaveLength(2);
    expect(getPoints(circle(0, 5), line([0, 3], [9, 3]))).toHaveLength(1);
    expect(getPoints(circle(0, 5), circle(6, 5))).toHaveLength(2);
  });

  it('gives a single point when they only touch', () => {
    expect(getPoints(circle(0, 5), line([-9, 5], [9, 5]))).toHaveLength(1);
    expect(getPoints(circle(0, 5), circle(8, 3))).toHaveLength(1);
    expect(getPoints(circle(0, 5), circle(8.1, 3))).toEqual([]);
  });

  it('finds where smooth curves cross', () => {
    expect(getPoints(curve, line([5, -9], [5, 9]))).toHaveLength(1);
    expect(getPoints(curve, line([-1, -0.5], [11, -0.5]))).toHaveLength(2);
    expect(getPoints(curve, circle(5, 3))).toHaveLength(2);
    expect(getPoints(curve, line([5, 1], [5, 9]))).toEqual([]);
  });

  it('gives nothing for the same path', () => {
    expect(findCrossings(curve, curve)).toEqual([]);
    expect(findCrossings(circle(0, 5), circle(0, 5))).toEqual([]);
    expect(findCrossings(line([0, 0], [5, 0]), line([3, 0], [8, 0]))).toEqual(
      [],
    );
  });
});
