import { describe, expect, it } from 'vitest';

import { type Point2, type SketchShape } from '../../../types/Feature';
import { createShape, findShapeAt } from './sketchShapes';

describe('createShape', () => {
  const POINTS: Point2[] = [
    [0, 0],
    [10, 5],
    [20, 0],
  ];

  it('needs three points to draw a spline, the pointer being on the last one after a click', () => {
    const [first, second, third] = POINTS;

    expect(createShape('spline', [first, second])).toBeUndefined();
    expect(createShape('spline', [first, second, second])).toBeUndefined();
    expect(createShape('spline', [...POINTS, third])).toEqual({
      points: POINTS,
      type: 'spline',
    });
  });

  it('closes a spline whose last point is the first one', () => {
    const [first, second] = POINTS;

    expect(createShape('spline', [...POINTS, first])).toEqual({
      isClosed: true,
      points: POINTS,
      type: 'spline',
    });
    expect(createShape('spline', [first, second, first])).toEqual({
      points: [first, second, first],
      type: 'spline',
    });
  });
});

describe('findShapeAt', () => {
  const circle = (diameter: number, x = 0): SketchShape => ({
    diameter,
    type: 'circle',
    x,
    y: 0,
  });
  const curve: SketchShape = {
    points: [
      [-5, 0],
      [0, 5],
      [5, 0],
    ],
    type: 'spline',
  };
  const source = {
    bodyId: 'body',
    center: [0, 0, 0] as [number, number, number],
    count: 1,
    index: 0,
  };

  it('finds the smallest closed shape around the point', () => {
    const shapes = [circle(20), circle(4), circle(10)];

    expect(findShapeAt(shapes, [0, 0])).toBe(1);
    expect(findShapeAt(shapes, [4, 0])).toBe(2);
    expect(findShapeAt(shapes, [12, 0])).toBe(-1);
  });

  it('leaves out what has no inside, or is only there to be measured from', () => {
    const closedCurve = { ...curve, isClosed: true } as SketchShape;

    expect(findShapeAt([curve], [0, 2])).toBe(-1);
    expect(findShapeAt([closedCurve], [0, 2])).toBe(0);
    expect(findShapeAt([{ ...circle(10), source }], [0, 0])).toBe(-1);
    expect(
      findShapeAt([{ ...circle(10), isDrawn: true, source }], [0, 0]),
    ).toBe(0);
  });
});
