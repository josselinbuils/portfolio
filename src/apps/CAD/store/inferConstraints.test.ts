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

  describe('on something else', () => {
    const slanted: SketchShape = {
      points: [
        [0, 0],
        [30, 40],
      ],
      type: 'line',
    };
    const infer = (shape: SketchShape, clicks: Point2[], other = slanted) =>
      inferConstraints([other, shape], [], clicks);
    const edge = (shape: number) => ({ index: 0, kind: 'edge', shape });
    const start = { index: 0, kind: 'point', shape: 1 };

    it('keeps the ends of a line along it, in its middle or at a right angle', () => {
      const along: Point2[] = [
        [3, 4],
        [3, 60],
      ];
      expect(infer({ points: along, type: 'line' }, along)).toEqual([
        { entities: [start, edge(0)], type: 'coincident' },
        { entities: [edge(1)], type: 'vertical' },
      ]);

      const fromMiddle: Point2[] = [
        [15, 20],
        [23, 14],
      ];
      expect(infer({ points: fromMiddle, type: 'line' }, fromMiddle)).toEqual([
        { entities: [start, edge(0)], type: 'midpoint' },
        { entities: [edge(0), edge(1)], type: 'perpendicular' },
      ]);
    });

    it('links nothing where the click was free', () => {
      const points: Point2[] = [
        [15, 20],
        [23, 14],
      ];
      expect(infer({ points, type: 'line' }, [])).toEqual([]);
    });

    it('makes a circle touch a line, or go through a point', () => {
      const circle: SketchShape = { diameter: 10, type: 'circle', x: 50, y: 5 };
      const line: SketchShape = {
        points: [
          [0, 0],
          [90, 0],
        ],
        type: 'line',
      };
      const clicks: Point2[] = [
        [50, 5],
        [50, 0],
      ];
      expect(getTypes(infer(circle, clicks, line))).toEqual(['tangent']);
      expect(
        infer(
          { ...circle, x: 90 },
          [
            [90, 5],
            [90, 0],
          ],
          line,
        ),
      ).toEqual([
        {
          entities: [{ index: 1, kind: 'point', shape: 0 }, edge(1)],
          type: 'coincident',
        },
      ]);
    });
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
