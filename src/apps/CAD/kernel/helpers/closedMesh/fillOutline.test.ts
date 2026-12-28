import { describe, expect, it } from 'vitest';

import { type Point3 } from '../../../types/Feature';
import { cross, subtract } from '../../../utils/plane';
import { fillOutline } from './fillOutline';
import { getBoundary, getSides, reverse, type Segment } from './getBoundary';

describe('fillOutline', () => {
  const near = (value: number, digits = 2): unknown =>
    expect.closeTo(value, digits);

  const getSegments = (length: number, start = 0): Segment[] =>
    Array.from({ length }, (_, index) => [
      start + index,
      start + ((index + 1) % length),
    ]);

  const fill = (outline: Segment[], points: Point3[]) => {
    const triangles = fillOutline(outline, points);
    const area = triangles.reduce((sum, triangle) => {
      const [a, b, c] = triangle.map((index) => points[index]);
      return sum + Math.hypot(...cross(subtract(b, a), subtract(c, a))) / 2;
    }, 0);
    const remaining = [...getSides(triangles), ...outline.map(reverse)];

    return { area, isClosed: getBoundary(remaining).length === 0 };
  };

  it('leaves the hole and the notch of an outline empty', () => {
    const points: Point3[] = [
      [0, 0, 0],
      [10, 0, 0],
      [10, 10, 0],
      [5, 3, 0],
      [0, 10, 0],
      [4, 1, 0],
      [4, 2, 0],
      [6, 2, 0],
      [6, 1, 0],
    ];
    const outline = [...getSegments(5), ...getSegments(4, 5)];

    expect(fill(outline, points)).toEqual({
      area: near(100 - 35 - 2),
      isClosed: true,
    });
  });

  it('leaves the many holes of a plate empty', () => {
    const points: Point3[] = [
      [0, 0, 0],
      [100, 0, 0],
      [100, 100, 0],
      [0, 100, 0],
    ];
    const outline = getSegments(4);

    for (let hole = 0; hole < 100; hole++) {
      const [x, y] = [(hole % 10) * 10 + 5, Math.floor(hole / 10) * 10 + 5];
      outline.push(...getSegments(12, points.length));

      for (let index = 0; index < 12; index++) {
        const angle = (-index * Math.PI) / 6;
        points.push([x + 3 * Math.cos(angle), y + 3 * Math.sin(angle), 0]);
      }
    }
    const holeArea = 12 * 0.5 * 9 * Math.sin(Math.PI / 6);

    expect(fill(outline, points)).toEqual({
      area: near(100 * (100 - holeArea)),
      isClosed: true,
    });
  });

  it('fills an outline whose sides cross each other', () => {
    const points: Point3[] = [
      [0, 0, 0],
      [5, 0.1, 0],
      [10, 0, 0],
      [7, 0.02, 0],
      [3, 0.05, 0],
    ];
    expect(fill(getSegments(5), points)).toEqual({
      area: near(0, 0),
      isClosed: true,
    });
  });
});
