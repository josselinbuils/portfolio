import { describe, expect, it } from 'vitest';

import { type Point2 } from '../../../types/Feature';
import {
  evaluate,
  getThreadCells,
  type ThreadCell,
  type ThreadShape,
  TURN,
} from './getThreadCells';

describe('getThreadCells', () => {
  const screw: ThreadShape = {
    depth: 0.375,
    height: 10,
    isInside: false,
    pitch: 1,
    radius: 3,
    width: 0.875,
  };
  const nut: ThreadShape = { ...screw, isInside: true, radius: 3.15 };
  const stopped = { ...screw, length: 8 };

  const getCross = ([x, y]: Point2, a: Point2, b: Point2) =>
    (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);

  /** What is at a height, a number of turns being the same place. */
  function getRadius(cells: ThreadCell[], [angle, height]: Point2): number[] {
    return Array.from({ length: 16 }, (_, turn): Point2 => [
      angle + (turn - 2) * TURN,
      height,
    ]).flatMap((point) =>
      cells
        .filter(({ corners }) => {
          const sides = corners.map((corner, index) =>
            getCross(point, corner, corners[(index + 1) % corners.length]),
          );
          return (
            sides.every((side) => side >= 0) || sides.every((side) => side <= 0)
          );
        })
        .map(({ radius }) => evaluate(radius, point)),
    );
  }

  const places = Array.from({ length: 200 }, (_, index): Point2 => [
    (0.1 + index * 1.234567) % TURN,
    (0.1 + index * 0.7654321) % 10,
  ]);

  it.each([
    ['a screw', screw],
    ['a nut', nut],
    ['a screw that stops before the end', stopped],
    ['a nut that stops before the end', { ...stopped, isInside: true }],
  ])('covers %s once', (_, shape) => {
    const cells = getThreadCells(shape);

    places.forEach((place) => {
      expect(getRadius(cells, place)).toHaveLength(1);
    });
  });

  it('makes a nut that goes on its screw', () => {
    const [screwCells, nutCells] = [screw, nut].map(getThreadCells);

    const gaps = places.map(
      (place) =>
        getRadius(nutCells, place)[0] - getRadius(screwCells, place)[0],
    );
    expect(Math.min(...gaps)).toBeCloseTo(0.15);
  });

  it('keeps the diameter where the thread stops', () => {
    const cells = getThreadCells(stopped);

    expect(getRadius(cells, [1, 8.5])).toEqual([3]);
    expect(Math.min(...getRadius(cells, [1, 0.01]))).toBeLessThan(2.7);
  });
});
