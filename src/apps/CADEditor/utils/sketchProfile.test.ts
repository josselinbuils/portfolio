import { describe, expect, it } from 'vitest';

import { type Point2, type SketchShape } from '../types/Feature';
import {
  getClosedShapes,
  getDefaultProfiles,
  getFilledOutlines,
  getNestingDepths,
  groupOutlines,
} from './sketchProfile';
import { containsPoint, getArea } from './sketchSides';

const createRectangle = (
  [left, bottom]: Point2,
  [right, top]: Point2,
): SketchShape => ({
  height: top - bottom,
  type: 'rectangle',
  width: right - left,
  x: (left + right) / 2,
  y: (bottom + top) / 2,
});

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

describe('the areas of shapes that cross each other', () => {
  const circle = (x: number, diameter: number): SketchShape => ({
    diameter,
    type: 'circle',
    x,
    y: 0,
  });
  const line = (...points: Point2[]): SketchShape => ({ points, type: 'line' });
  const compare = (a: number, b: number) => a - b;
  const getAreas = (shapes: SketchShape[]) =>
    getClosedShapes({ shapes }).map((shape) =>
      Number(getArea(shape).toFixed(3)),
    );

  /** What two circles of the same radius have in common. */
  const getLens = (radius: number, gap: number) =>
    2 * radius ** 2 * Math.acos(gap / (2 * radius)) -
    (gap / 2) * Math.sqrt(4 * radius ** 2 - gap ** 2);

  it('cuts two circles where they cross', () => {
    const lens = getLens(5, 6);
    const crescent = 25 * Math.PI - lens;

    expect(getAreas([circle(0, 10), circle(6, 10)]).sort(compare)).toEqual(
      [lens, crescent, crescent].map((area) => Number(area.toFixed(3))),
    );
  });

  it('cuts a shape by a line that goes through it, but not by one that stops inside', () => {
    const square = createRectangle([0, 0], [10, 10]);

    expect(getAreas([square, line([4, -5], [4, 15])])).toEqual([60, 40]);
    expect(getAreas([square, line([4, 0], [4, 10])])).toEqual([60, 40]);
    expect(
      getClosedShapes({ shapes: [square, line([4, -5], [4, 5])] }),
    ).toEqual([square]);
  });

  it('finds what only lines that cross each other surround', () => {
    const shapes = [
      line([-1, 0], [11, 0]),
      line([10, -1], [10, 6]),
      line([11, 5], [-1, 5]),
      line([0, 6], [0, -1]),
    ];
    expect(getAreas(shapes)).toEqual([50]);
    expect(getDefaultProfiles({ shapes })).toEqual([0]);
  });

  it('gives each of two shapes that share a part of a side', () => {
    const shapes = [
      createRectangle([0, 0], [10, 10]),
      createRectangle([10, 2], [15, 6]),
    ];
    expect(getAreas(shapes)).toEqual([100, 20]);
    expect(getNestingDepths(getClosedShapes({ shapes }))).toEqual([0, 0]);
  });

  it('gives the holes that touch the side of what they are in', () => {
    const shapes = [
      createRectangle([0, 0], [10, 10]),
      createRectangle([0, 2], [4, 6]),
    ];
    expect(getAreas(shapes).sort(compare)).toEqual([16, 84]);
  });

  it('handles arcs that are on the same circle', () => {
    const height = 5 * (1 - Math.SQRT1_2);
    const [x, y] = [5 * Math.SQRT1_2, 5 * Math.SQRT1_2];
    const arc: SketchShape = {
      height,
      points: [
        [x, -y],
        [x, y],
      ],
      type: 'arc',
    };
    expect(getAreas([circle(0, 10), { ...arc, height: -height }])).toEqual([
      Number((25 * Math.PI).toFixed(3)),
    ]);
    // On the other side of the line of its ends, it cuts the circle
    expect(getAreas([circle(0, 10), arc])).toHaveLength(2);
  });

  it('keeps their numbers when the sizes change', () => {
    const create = (width: number, diameter: number) => ({
      shapes: [
        createRectangle([0, -10], [width, 10]),
        circle(0, diameter),
        line([-20, 3], [60, 3]),
      ],
    });
    // A point of each area, which stays in it
    const points: Point2[] = [
      [-1, 0],
      [-1, 4],
      [1, 0],
      [1, 4],
      [15, 0],
      [15, 4],
    ];
    const getNumbers = (sketch: { shapes: SketchShape[] }) => {
      const areas = getClosedShapes(sketch);
      return points.map((point) =>
        areas.findIndex((area) => containsPoint(area, point)),
      );
    };
    const numbers = getNumbers(create(20, 14));

    expect(numbers.toSorted(compare)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(getNumbers(create(40, 14))).toEqual(numbers);
    expect(getNumbers(create(17, 9))).toEqual(numbers);
    expect(getNumbers(create(30, 19))).toEqual(numbers);
  });

  it('fills what the shapes cover by default, except their holes', () => {
    const shapes = [
      createRectangle([0, 0], [20, 20]),
      createRectangle([10, 10], [30, 30]),
      createRectangle([2, 2], [6, 6]),
    ];
    // Without what their holes take
    const areas = getAreas(shapes);
    const filled = getDefaultProfiles({ shapes }).map((index) => areas[index]);

    expect(areas).toHaveLength(4);
    expect(filled.sort(compare)).toEqual([100, 300, 300]);
  });

  it('goes around several areas without their common sides', () => {
    const shapes = [
      createRectangle([0, 0], [10, 10]),
      line([4, -5], [4, 15]),
      line([-5, 5], [15, 5]),
    ];
    const [outline, ...others] = getFilledOutlines({ shapes }).shapes;

    expect(getClosedShapes({ shapes })).toHaveLength(4);
    expect(others).toEqual([]);
    expect(outline).toEqual(shapes[0]);
  });

  it('tells the holes that touch what they are in', () => {
    const shapes = [
      createRectangle([0, 0], [10, 10]),
      createRectangle([2, 2], [6, 6]),
      line([0, 0], [2, 2]),
      line([0, 0], [2, 4]),
    ];
    // The triangle between both lines touches the square and its hole
    const areas = getClosedShapes({ shapes });
    const triangle = areas.findIndex((area) => getArea(area) < 3);

    expect(areas).toHaveLength(3);
    expect(containsPoint(areas[triangle], [1, 1.5])).toBe(true);
    expect(
      getFilledOutlines(
        { shapes },
        areas.flatMap((_, index) => (index === triangle ? [] : [index])),
      ).areTouching,
    ).toBe(true);
    expect(
      groupOutlines(getFilledOutlines({ shapes }, [triangle]).shapes),
    ).toHaveLength(1);
  });

  it('gives the areas of smooth curves', () => {
    const curve: SketchShape = {
      points: [
        [-5, 2],
        [2, 4],
        [8, 6],
        [15, 3],
      ],
      type: 'spline',
    };
    const blob: SketchShape = {
      isClosed: true,
      points: [
        [2, 2],
        [8, 2],
        [5, 8],
      ],
      type: 'spline',
    };
    const [first, second] = getAreas([
      createRectangle([0, 0], [10, 10]),
      curve,
    ]);

    expect(getClosedShapes({ shapes: [curve] })).toEqual([]);
    expect(getClosedShapes({ shapes: [blob] })).toEqual([blob]);
    expect(first + second).toBeCloseTo(100, 6);
    expect(getAreas([blob, curve])).toHaveLength(2);
  });

  it('only uses what follows a body when it is drawn', () => {
    const source = { bodyId: 'body', center: [0, 0, 0], count: 1, index: 0 };
    const shape = { ...circle(0, 10), source } as SketchShape;

    expect(getClosedShapes({ shapes: [shape] })).toEqual([]);
    expect(
      getClosedShapes({ shapes: [{ ...shape, isDrawn: true }] }),
    ).toHaveLength(1);
  });

  it('stays fast with hundreds of shapes', () => {
    const shapes = Array.from({ length: 300 }, (_, index) =>
      circle((index % 20) * 7 + Math.floor(index / 20), 10),
    );
    const start = performance.now();
    getClosedShapes({ shapes });
    const firstDuration = performance.now() - start;

    for (let index = 0; index < 100; index++) {
      getClosedShapes({ shapes });
    }
    // The next calls, on each move of the pointer, do not compute them again
    expect(performance.now() - start - firstDuration).toBeLessThan(
      firstDuration,
    );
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
