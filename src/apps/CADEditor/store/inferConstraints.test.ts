import { describe, expect, it } from 'vitest';

import {
  type Point2,
  type SketchConstraint,
  type SketchShape,
} from '../types/Feature';
import { inferConstraints } from './inferConstraints';

describe('inferConstraints', () => {
  const getTypes = (constraints: SketchConstraint[]) =>
    constraints.map(({ type }) => type);

  it('keeps the lines linked, horizontal or vertical', () => {
    const corners: Point2[] = [
      [5, 5],
      [30, 5],
      [30, 20],
      [5, 20],
    ];
    const shapes: SketchShape[] = [];
    const constraints = corners.flatMap((start, index) => {
      const points = [start, corners[(index + 1) % 4]];
      shapes.push({ points, type: 'line' });

      return inferConstraints(shapes, [], points);
    });

    expect(getTypes(constraints)).toEqual([
      'horizontal',
      'coincident',
      'vertical',
      'coincident',
      'horizontal',
      'coincident',
      'coincident',
      'vertical',
    ]);
  });

  it('only links the clicked points of a rectangle', () => {
    const rectangle: SketchShape = {
      height: 10,
      type: 'rectangle',
      width: 20,
      x: 10,
      y: 5,
    };
    expect(
      inferConstraints(
        [rectangle],
        [],
        [
          [0, 0],
          [20, 10],
        ],
      ),
    ).toEqual([
      {
        entities: [
          { index: 0, kind: 'point', shape: 0 },
          { index: 0, kind: 'point', shape: -1 },
        ],
        type: 'coincident',
      },
    ]);
  });

  it('leaves out what is already implied', () => {
    const shapes: SketchShape[] = [
      { diameter: 5, type: 'circle', x: 0, y: 0 },
      { diameter: 5, type: 'circle', x: 10, y: 0 },
      {
        points: [
          [0, 0],
          [10, 0],
        ],
        type: 'line',
      },
    ];
    const constraints: SketchConstraint[] = [
      {
        entities: [
          { index: 0, kind: 'point', shape: 0 },
          { index: 0, kind: 'point', shape: 1 },
        ],
        type: 'horizontal',
      },
    ];
    expect(
      getTypes(
        inferConstraints(shapes, constraints, [
          [0, 0],
          [10, 0],
        ]),
      ),
    ).toEqual(['coincident', 'coincident']);
  });
});
