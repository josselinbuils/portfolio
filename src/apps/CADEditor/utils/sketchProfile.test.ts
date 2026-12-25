import { describe, expect, it } from 'vitest';

import { type Point2, type SketchShape } from '../types/Feature';
import { getClosedShapes, getNestingDepths } from './sketchProfile';

describe('getClosedShapes', () => {
  const createLines = (...lines: [Point2, Point2][]): SketchShape[] =>
    lines.map((points) => ({ points, type: 'line' }));

  const TRIANGLE = createLines(
    [
      [0, 0],
      [10, 0],
    ],
    [
      [5, 8],
      [10, 0],
    ],
    [
      [5, 8],
      [0, 0],
    ],
  );

  it('links the lines whose ends meet, whatever their direction', () => {
    expect(getClosedShapes({ shapes: TRIANGLE })).toEqual([
      {
        points: [
          [0, 0],
          [10, 0],
          [5, 8],
        ],
        type: 'polyline',
      },
    ]);
  });

  it('keeps the order in which the shapes were drawn', () => {
    const circle: SketchShape = { diameter: 5, type: 'circle', x: 30, y: 0 };

    expect(
      getClosedShapes({ shapes: [...TRIANGLE, circle] }).map(
        ({ type }) => type,
      ),
    ).toEqual(['polyline', 'circle']);
  });

  it('leaves out the lines that are not part of a closed shape', () => {
    const circle: SketchShape = { diameter: 5, type: 'circle', x: 0, y: 0 };
    const branch = createLines(
      [
        [10, 0],
        [20, 0],
      ],
      [
        [20, 0],
        [30, 5],
      ],
    );
    expect(getClosedShapes({ shapes: [circle, ...branch] })).toEqual([circle]);
    expect(getClosedShapes({ shapes: [...branch, ...TRIANGLE] })).toHaveLength(
      1,
    );
  });

  it('leaves out the construction shapes', () => {
    const circle: SketchShape = { diameter: 5, type: 'circle', x: 0, y: 0 };
    const [first, ...others] = TRIANGLE;

    expect(
      getClosedShapes({
        shapes: [
          circle,
          { ...circle, construction: true },
          { ...first, construction: true },
          ...others,
        ],
      }),
    ).toEqual([circle]);
  });

  it('links the arcs too, even two of them with the same ends', () => {
    const points: Point2[] = [
      [0, 0],
      [10, 0],
    ];
    const reversed = points.toReversed();
    const above: SketchShape = { height: 5, points, type: 'arc' };
    const below: SketchShape = { height: 5, points: reversed, type: 'arc' };
    const [line] = createLines(reversed as [Point2, Point2]);

    expect(getClosedShapes({ shapes: [above, line] })).toEqual([
      { heights: [5, 0], points, type: 'polyline' },
    ]);
    expect(getClosedShapes({ shapes: [above, below] })).toEqual([
      { heights: [5, 5], points, type: 'polyline' },
    ]);
    expect(getClosedShapes({ shapes: [above] })).toEqual([]);
  });

  it('finds several shapes, even with a common point', () => {
    const mirrored = TRIANGLE.map((shape) => ({
      points:
        'points' in shape ? shape.points.map(([x, y]): Point2 => [-x, y]) : [],
      type: 'line' as const,
    }));
    expect(
      getClosedShapes({ shapes: [...TRIANGLE, ...mirrored] }),
    ).toHaveLength(2);
  });
});

describe('getNestingDepths', () => {
  const createSquare = (width: number, x = 0): SketchShape => ({
    height: width,
    type: 'rectangle',
    width,
    x,
    y: 0,
  });

  it('counts the shapes each one is inside of', () => {
    expect(
      getNestingDepths([
        { diameter: 5, type: 'circle', x: 0, y: 0 },
        createSquare(40),
        createSquare(20),
      ]),
    ).toEqual([2, 0, 1]);
  });

  it('does not count the shapes that only overlap', () => {
    expect(getNestingDepths([createSquare(20), createSquare(20, 10)])).toEqual([
      0, 0,
    ]);
  });
});
