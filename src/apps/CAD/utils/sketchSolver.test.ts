import { describe, expect, it } from 'vitest';

import {
  type Point2,
  type SketchConstraint,
  type SketchEntity,
  type SketchShape,
  type SketchSize,
} from '../types/Feature';
import { getValues } from './sketchConstraints';
import {
  getDistance,
  getEnds,
  getEntities,
  getPosition,
  ORIGIN,
} from './sketchEntities';
import { getDirection, getTurn, measure } from './sketchSizes';
import {
  analyseSketch,
  createAnchorEquations,
  createDragEquation,
  isIndependent,
  solveSketch,
} from './sketchSolver';

describe('sketchSolver', () => {
  const circle = (x: number, y: number, diameter: number): SketchShape => ({
    diameter,
    type: 'circle',
    x,
    y,
  });
  const arc = (height: number, ...points: Point2[]): SketchShape => ({
    height,
    points,
    type: 'arc',
  });
  const line = (...points: Point2[]): SketchShape => ({ points, type: 'line' });
  const edge = (shape: number, index = 0): SketchEntity => ({
    index,
    kind: 'edge',
    shape,
  });
  const point = (shape: number, index = 0): SketchEntity => ({
    index,
    kind: 'point',
    shape,
  });
  const size = (
    value: number,
    entities: SketchEntity[],
    type: SketchSize['measure'] = 'distance',
  ): SketchSize => ({
    entities,
    measure: type,
    offset: [0, 0],
    type: 'size',
    value,
  });
  const solve = (...parameters: Parameters<typeof solveSketch>) => {
    const solution = solveSketch(...parameters);

    if (!solution) {
      throw new Error('Not solved');
    }
    return solution;
  };
  const getAngle = (shapes: SketchShape[]) =>
    Math.abs(
      getTurn(getDirection(shapes, edge(0)), getDirection(shapes, edge(1))),
    );
  const getLength = (shapes: SketchShape[], entity: SketchEntity) =>
    getDistance(...getEnds(shapes, entity));

  /** Four lines that nearly form a rectangle, one of whose corners is on the origin. */
  const FRAME: SketchShape[] = [
    line([0, 0], [41, 2]),
    line([42, 1], [40, 22]),
    line([39, 20], [1, 19]),
    line([-1, 21], [1, 1]),
  ];
  const FRAME_CONSTRAINTS: SketchConstraint[] = [
    ...FRAME.map((_, index): SketchConstraint => ({
      entities: [point(index, 1), point((index + 1) % 4)],
      type: 'coincident',
    })),
    { entities: [edge(0)], type: 'horizontal' },
    { entities: [edge(1)], type: 'vertical' },
    { entities: [edge(2)], type: 'horizontal' },
    { entities: [edge(3)], type: 'vertical' },
    { entities: [point(0), ORIGIN], type: 'coincident' },
    size(40, [edge(0)]),
    size(20, [edge(1)]),
  ];

  const RECTANGLE: SketchShape = {
    height: 10,
    type: 'rectangle',
    width: 20,
    x: 0,
    y: 0,
  };
  const CROSS = [line([0, 0], [30, 2]), line([5, -10], [12, 14])];
  const CIRCLES = [circle(0, 0, 20), circle(24, 3, 12)];

  it.each<
    [string, SketchShape[], SketchConstraint, (shapes: SketchShape[]) => number]
  >([
    [
      'coincident points',
      CROSS,
      { entities: [point(0, 1), point(1)], type: 'coincident' },
      (shapes) =>
        getDistance(
          getPosition(shapes, point(0, 1)),
          getPosition(shapes, point(1)),
        ),
    ],
    [
      'radius of an arc',
      [arc(4, [0, 0], [20, 0])],
      size(15, [edge(0)]),
      (shapes) => measure(shapes, size(0, [edge(0)])) - 15,
    ],
    [
      'arc tangent to a line',
      [line([0, 0], [30, 0]), arc(5, [30, 0], [44, 12])],
      { entities: [edge(1), edge(0)], type: 'tangent' },
      (shapes) =>
        Math.abs(measure(shapes, size(0, [edge(1), edge(0)]))) -
        measure(shapes, size(0, [edge(1)])),
    ],
    [
      'coincident point and line',
      CROSS,
      { entities: [point(1), edge(0)], type: 'coincident' },
      (shapes) => measure(shapes, size(0, [point(1), edge(0)])),
    ],
    [
      'coincident point and circle',
      [...CIRCLES, line([30, 30], [40, 40])],
      { entities: [point(2), edge(0)], type: 'coincident' },
      (shapes) =>
        getDistance(
          getPosition(shapes, point(2)),
          getPosition(shapes, edge(0)),
        ) - getValues(shapes, edge(0))[2],
    ],
    [
      'concentric',
      CIRCLES,
      { entities: [edge(0), edge(1)], type: 'concentric' },
      (shapes) =>
        getDistance(getPosition(shapes, edge(0)), getPosition(shapes, edge(1))),
    ],
    [
      'equal lines',
      CROSS,
      { entities: [edge(0), edge(1)], type: 'equal' },
      (shapes) => getLength(shapes, edge(0)) - getLength(shapes, edge(1)),
    ],
    [
      'equal circles',
      CIRCLES,
      { entities: [edge(0), edge(1)], type: 'equal' },
      (shapes) => getValues(shapes, edge(0))[2] - getValues(shapes, edge(1))[2],
    ],
    [
      'horizontal',
      CROSS,
      { entities: [edge(0)], type: 'horizontal' },
      (shapes) => getDirection(shapes, edge(0))[1],
    ],
    [
      'horizontal points',
      CROSS,
      { entities: [point(0), point(1, 1)], type: 'horizontal' },
      (shapes) =>
        getPosition(shapes, point(0))[1] - getPosition(shapes, point(1, 1))[1],
    ],
    [
      'midpoint',
      CROSS,
      { entities: [point(1), edge(0)], type: 'midpoint' },
      (shapes) =>
        getDistance(
          getPosition(shapes, point(1)),
          getPosition(shapes, edge(0)),
        ),
    ],
    [
      'parallel',
      CROSS,
      { entities: [edge(0), edge(1)], type: 'parallel' },
      getAngle,
    ],
    [
      'perpendicular',
      CROSS,
      { entities: [edge(0), edge(1)], type: 'perpendicular' },
      (shapes) => getAngle(shapes) - 90,
    ],
    [
      'tangent line',
      [circle(0, 0, 20), line([-20, 14], [30, 18])],
      { entities: [edge(0), edge(1)], type: 'tangent' },
      (shapes) =>
        Math.abs(measure(shapes, size(0, [edge(0), edge(1)]))) -
        getValues(shapes, edge(0))[2],
    ],
    [
      'tangent circles',
      CIRCLES,
      { entities: [edge(0), edge(1)], type: 'tangent' },
      (shapes) =>
        getDistance(
          getPosition(shapes, edge(0)),
          getPosition(shapes, edge(1)),
        ) -
        getValues(shapes, edge(0))[2] -
        getValues(shapes, edge(1))[2],
    ],
    [
      'vertical',
      CROSS,
      { entities: [edge(1)], type: 'vertical' },
      (shapes) => getDirection(shapes, edge(1))[0],
    ],
    [
      'angle',
      CROSS,
      size(60, [edge(0), edge(1)], 'angle'),
      (shapes) => getAngle(shapes) - 60,
    ],
    [
      'supplementary angle',
      CROSS,
      size(120, [edge(0), edge(1)], 'supplement'),
      (shapes) => getAngle(shapes) - 60,
    ],
    [
      'diameter',
      CIRCLES,
      size(30, [edge(0)]),
      (shapes) => 2 * getValues(shapes, edge(0))[2] - 30,
    ],
    [
      'horizontal distance',
      CROSS,
      size(3, [point(0, 1), point(1, 1)], 'horizontal'),
      (shapes) =>
        getPosition(shapes, point(0, 1))[0] -
        getPosition(shapes, point(1, 1))[0] -
        3,
    ],
  ])('satisfies: %s', (_, shapes, constraint, getError) => {
    const solution = solve(shapes, [constraint]);

    expect(getError(shapes)).not.toBeCloseTo(0, 4);
    expect(getError(solution)).toBeCloseTo(0, 4);
    expect(isIndependent(solution, [], constraint)).toBe(true);
    expect(isIndependent(solution, [constraint], constraint)).toBe(false);
  });

  it('keeps the lengths when a constraint only turns a line', () => {
    const [vertical] = solve(
      [line([0, 0], [0, 10])],
      [{ entities: [edge(0)], type: 'horizontal' }],
    );
    expect(getLength([vertical], edge(0))).toBeCloseTo(10, 3);
  });

  it('fully defines a rectangle made of four lines', () => {
    const shapes = solve(FRAME, FRAME_CONSTRAINTS);
    const { freedom, isDefined } = analyseSketch(shapes, FRAME_CONSTRAINTS);

    expect(shapes.map((shape) => getValues([shape], edge(0)))).toEqual([
      [0, 0, 40, 0],
      [40, 0, 40, 20],
      [40, 20, 0, 20],
      [0, 20, 0, 0],
    ]);
    expect(freedom).toBe(0);
    expect(shapes.every((_, index) => isDefined(edge(index)))).toBe(true);
  });

  it('tells what can still move', () => {
    const constraints = FRAME_CONSTRAINTS.slice(0, -1);
    const shapes = solve(FRAME, constraints);
    const { freedom, isDefined } = analyseSketch(shapes, constraints);

    expect(freedom).toBe(1);
    expect(shapes.map((_, index) => isDefined(edge(index)))).toEqual([
      true,
      false,
      false,
      false,
    ]);
  });

  it.each<[string, SketchShape, SketchEntity]>([
    ['line', line([-10, 0], [0, 0]), edge(1)],
    ['arc', arc(-3, [-10, -1], [0, 0]), edge(1)],
  ])('makes an arc go on from a %s', (_, before, next) => {
    // The height of the arc is far from the one that makes it tangent
    const shapes = [before, arc(-1, [0, 0], [2, 2])];
    const link: SketchConstraint = {
      entities: [point(0, 1), point(1)],
      type: 'coincident',
    };
    const tangent: SketchConstraint = {
      entities: [next, edge(0)],
      type: 'tangent',
    };
    const solution = solve(shapes, [link, tangent]);
    const [[x, y], [centerX, centerY]] = [point(1), edge(1)].map((entity) =>
      getPosition(solution, entity),
    );
    const [startX, startY] =
      before.type === 'line'
        ? getPosition(solution, point(0))
        : [
            x + getPosition(solution, edge(0))[1] - y,
            y - getPosition(solution, edge(0))[0] + x,
          ];

    expect(
      (centerX - x) * (startX - x) + (centerY - y) * (startY - y),
    ).toBeCloseTo(0);
    expect(analyseSketch(solution, [link, tangent]).freedom).toBe(
      analyseSketch(solution, [link]).freedom - 1,
    );
  });

  it('refuses a size that contradicts the others', () => {
    const shapes = solve(FRAME, FRAME_CONSTRAINTS);

    expect(
      solveSketch(shapes, [...FRAME_CONSTRAINTS, size(35, [edge(2)])]),
    ).toBeUndefined();
    expect(isIndependent(shapes, FRAME_CONSTRAINTS, size(40, [edge(2)]))).toBe(
      false,
    );
  });

  it('refuses to turn a shape inside out', () => {
    const fix = (index: number, at: Point2): SketchConstraint => ({
      at,
      entities: [point(0, index)],
      type: 'fix',
    });
    expect(
      solveSketch([RECTANGLE], [fix(0, [5, 0]), fix(2, [0, 5])]),
    ).toBeUndefined();
  });

  it('keeps the constraints while a point is dragged', () => {
    const constraints = FRAME_CONSTRAINTS.slice(0, -2);
    const start = solve(FRAME, constraints);
    const shapes = solve(start, constraints, [
      createDragEquation(start, point(2), [40, 20], [70, 35]),
    ]);
    expect(shapes.map((shape) => getValues([shape], edge(0)))).toEqual([
      [0, 0, 70, 0],
      [70, 0, 70, 35],
      [70, 35, 0, 35],
      [0, 35, 0, 0],
    ]);
  });

  it('gets as close as it can when a dragged point is held', () => {
    const constraints = [
      { entities: [point(0), ORIGIN], type: 'coincident' as const },
      size(10, [edge(0)]),
    ];
    const start = [line([0, 0], [10, 0])];
    const [arm] = solve(start, constraints, [
      createDragEquation(start, point(0, 1), [10, 0], [30, 30]),
    ]);
    const [, end] = getEnds([arm], edge(0));

    expect(end[0]).toBeCloseTo(Math.SQRT1_2 * 10, 1);
    expect(end[1]).toBeCloseTo(Math.SQRT1_2 * 10, 1);
  });

  it('drags the side of a rectangle sideways, and the rim of a circle', () => {
    const start = [RECTANGLE, circle(50, 0, 10)];
    const shapes = solve(
      start,
      [],
      [
        createDragEquation(start, edge(0, 1), [10, 0], [16, 4]),
        createDragEquation(start, edge(1), [55, 0], [50, 8]),
      ],
    );
    const [rectangle, disc] = shapes.map((_, index) =>
      getEntities(shapes[index], index).flatMap((entity) =>
        entity.kind === 'edge'
          ? getValues(shapes, entity).map((value) => Math.round(value * 100))
          : [],
      ),
    );
    expect(rectangle.slice(0, 6)).toEqual([
      -1000, -500, 1600, -500, 1600, -500,
    ]);
    expect(disc).toEqual([5000, 0, 800]);
  });

  it('resizes a picture from its corners, and turns it when nothing holds its bottom', () => {
    const start: SketchShape[] = [
      {
        outlines: [],
        points: [
          [0, 0],
          [20, 0],
        ],
        ratio: 0.5,
        type: 'picture',
      },
    ];
    const drag = (constraints: SketchConstraint[], index: number, to: Point2) =>
      solve(
        start,
        [...constraints, ...createAnchorEquations(start, point(0, index))],
        [
          createDragEquation(
            start,
            point(0, index),
            getPosition(start, point(0, index)),
            to,
          ),
        ],
      );
    const horizontal: SketchConstraint = {
      entities: [edge(0)],
      type: 'horizontal',
    };
    const getCorners = (shapes: SketchShape[]) =>
      [0, 1, 2, 3, 4].map((index) =>
        getPosition(shapes, point(0, index)).map(
          (value) => Math.round(value * 100) / 100 + 0,
        ),
      );

    expect(getCorners(start)).toEqual([
      [0, 0],
      [20, 0],
      [20, 10],
      [0, 10],
      [10, 5],
    ]);
    expect(getCorners(drag([horizontal], 2, [40, 20]))[2]).toEqual([40, 20]);
    expect(getCorners(drag([horizontal], 0, [10, 5]))).toEqual([
      [10, 5],
      [20, 5],
      [20, 10],
      [10, 10],
      [15, 7.5],
    ]);
    // A quarter of a turn around the first corner
    expect(getCorners(drag([], 2, [-10, 20]))).toEqual([
      [0, 0],
      [0, 20],
      [-10, 20],
      [-10, 0],
      [-5, 10],
    ]);
  });

  it('only moves the points of a spline that are held or dragged', () => {
    const spline: SketchShape = {
      points: [
        [0, 0],
        [5, 5],
        [10, 0],
      ],
      type: 'spline',
    };
    const shapes = [spline, line([20, 0], [20, 10])];
    const [held] = solveSketch(shapes, [
      { entities: [point(0, 2), point(1)], type: 'coincident' },
      { entities: [edge(1)], type: 'vertical' },
      { at: [20, 0, 20, 10], entities: [edge(1)], type: 'fix' },
    ])!;
    const drag = (entity: SketchEntity) =>
      solveSketch(
        [spline],
        [],
        [createDragEquation([spline], entity, [5, 5], [6, 8])],
      )![0];

    expect(held).toEqual({
      ...spline,
      points: [
        [0, 0],
        [5, 5],
        [20, 0],
      ],
    });
    expect(drag(point(0, 1))).toEqual({
      ...spline,
      points: [
        [0, 0],
        [6, 8],
        [10, 0],
      ],
    });
    expect(drag(edge(0))).toEqual({
      ...spline,
      points: [
        [1, 3],
        [6, 8],
        [11, 3],
      ],
    });
    expect(analyseSketch([spline], []).freedom).toBe(6);
    expect(
      solveSketch(
        [spline],
        [{ entities: [point(0), point(0, 1)], type: 'coincident' }],
      ),
    ).toBeUndefined();
  });

  it('solves shapes that are far from their constraints', () => {
    const shapes = [
      line([90, -60], [150, -100]),
      line([-50, 10], [-20, 70]),
      line([10, 10], [-30, 45]),
      line([200, 0], [170, -90]),
    ];
    const solution = solve(shapes, FRAME_CONSTRAINTS);

    expect(analyseSketch(solution, FRAME_CONSTRAINTS).freedom).toBe(0);
    expect(getLength(solution, edge(2))).toBeCloseTo(40, 4);
  });
});
