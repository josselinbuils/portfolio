import { describe, expect, it } from 'vitest';

import {
  type Point2,
  type SketchConstraint,
  type SketchContent,
  type SketchEntity,
  type SketchShape,
} from '../types/Feature';
import { getClosedShapes } from './sketchProfile';
import { analyseSketch, createEquation } from './sketchSolver';
import { getTrimmedPart, trimSketch } from './trimSketch';

describe('trimSketch', () => {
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
  const trim = (...parameters: Parameters<typeof trimSketch>) => {
    const { constraints = [], shapes } = trimSketch(...parameters);
    const errors = constraints.flatMap((constraint) =>
      createEquation(constraint, shapes).getErrors(shapes),
    );
    expect(Math.max(0, ...errors.map(Math.abs))).toBeLessThan(1e-9);

    return { constraints, shapes };
  };
  const getFreedom = ({ constraints = [], shapes }: SketchContent) =>
    analyseSketch(shapes, constraints).freedom;

  const LINE = line([0, 0], [30, 0]);
  const CROSSINGS = [line([10, -5], [10, 5]), line([20, 0], [20, 8])];
  const CIRCLE: SketchShape = { diameter: 10, type: 'circle', x: 0, y: 0 };
  const RECTANGLE: SketchShape = {
    height: 20,
    type: 'rectangle',
    width: 40,
    x: 0,
    y: 0,
  };

  it('cuts a line in two, whose parts stay aligned and held where it was cut', () => {
    const horizontal: SketchConstraint = {
      entities: [edge(0)],
      type: 'horizontal',
    };
    const { constraints, shapes } = trim(
      {
        constraints: [
          horizontal,
          {
            entities: [edge(0)],
            measure: 'distance',
            offset: [0, 0],
            type: 'size',
            value: 30,
          },
        ],
        shapes: [LINE, ...CROSSINGS],
      },
      edge(0),
      [15, 0.2],
    );
    expect(shapes).toMatchObject([
      line([0, 0], [10, 0]),
      ...CROSSINGS,
      line([20, 0], [30, 0]),
    ]);
    expect(constraints).toEqual([
      horizontal,
      { entities: [point(0, 1), edge(1)], type: 'coincident' },
      { entities: [point(3), point(2)], type: 'coincident' },
      { entities: [point(3), edge(0)], type: 'coincident' },
      { entities: [point(3, 1), edge(0)], type: 'coincident' },
    ]);
  });

  it('keeps the only part that is left at an end', () => {
    const { shapes } = trim({ shapes: [LINE, ...CROSSINGS] }, edge(0), [2, 0]);

    expect(shapes).toMatchObject([line([10, 0], [30, 0]), ...CROSSINGS]);
  });

  it('stops where a spline crosses it, but does not trim a spline', () => {
    const spline: SketchShape = {
      points: [
        [10, -5],
        [12, 0],
        [18, 4],
      ],
      type: 'spline',
    };
    const { constraints, shapes } = trim(
      { shapes: [LINE, spline] },
      edge(0),
      [5, 0],
    );
    const [{ points: ends = [] }] = shapes as { points?: Point2[] }[];

    expect(ends[0][0]).toBeCloseTo(12, 6);
    expect(ends[1]).toEqual([30, 0]);
    // It is cut at one of the points of the spline
    expect(constraints).toEqual([
      { entities: [point(0), point(1, 1)], type: 'coincident' },
    ]);
    const lower = trim(
      { shapes: [line([0, -2], [30, -2]), spline] },
      edge(0),
      [5, -2],
    );

    expect(lower.constraints).toEqual([]);
    expect(lower.shapes[0]).toMatchObject({ type: 'line' });
    expect(() =>
      trimSketch({ shapes: [LINE, spline] }, edge(1), [12, 0]),
    ).toThrow('A spline cannot be trimmed.');
  });

  it('removes a shape that nothing crosses', () => {
    expect(trim({ shapes: [LINE, CIRCLE] }, edge(1), [5, 0]).shapes).toEqual([
      LINE,
    ]);
    expect(getTrimmedPart([CIRCLE], edge(0), [5, 0])).toBe(CIRCLE);
  });

  it('leaves an arc of a circle, whose diameter becomes a radius', () => {
    const { constraints, shapes } = trim(
      {
        constraints: [
          {
            entities: [edge(0)],
            measure: 'distance',
            offset: [0, 0],
            type: 'size',
            value: 10,
          },
          { at: [0, 0], entities: [point(0)], type: 'fix' },
        ],
        shapes: [CIRCLE, line([-9, 3], [9, 3])],
      },
      edge(0),
      [0, 5],
    );
    // What is left goes from the left crossing to the right one, below the line
    expect(shapes[0]).toMatchObject({ type: 'arc' });
    expect('points' in shapes[0] && shapes[0].points.flat()).toEqual(
      [-4, 3, 4, 3].map((value) => expect.closeTo(value) as number),
    );
    expect('height' in shapes[0] && shapes[0].height).toBeCloseTo(-8);
    expect(constraints).toMatchObject([
      { type: 'size', value: 5 },
      { entities: [point(0, 2)], type: 'fix' },
      { entities: [point(0, 0), edge(1)], type: 'coincident' },
      { entities: [point(0, 1), edge(1)], type: 'coincident' },
    ]);
  });

  it('trims an arc again, on both sides', () => {
    const shapes: SketchShape[] = [
      {
        height: 5,
        points: [
          [-5, 0],
          [5, 0],
        ],
        type: 'arc',
      },
      line([-3, 0], [-3, 9]),
      line([3, 0], [3, 9]),
    ];
    const trimmed = trim({ shapes }, edge(0), [0, 5]);

    expect(trimmed.shapes).toHaveLength(4);
    // Two ends that slide on two lines, and a common circle
    expect(getFreedom(trimmed)).toBe(5 + 4 + 4 + 5 - 2 - 3);
  });

  it('opens a rectangle, whose other sides stay held together', () => {
    const { constraints, shapes } = trim(
      { shapes: [RECTANGLE, { ...CIRCLE, y: -10 }] },
      edge(0),
      [1, -10],
    );
    expect(shapes.map(({ type }) => type)).toEqual([
      'line',
      'circle',
      'line',
      'line',
      'line',
      'line',
    ]);
    // Position, width and height, and the circle
    expect(getFreedom({ constraints, shapes })).toBe(4 + 3);
  });

  it('joins two shapes once their common parts are removed', () => {
    const start: SketchContent = {
      shapes: [RECTANGLE, { ...CIRCLE, x: 20 }],
    };
    const withoutSide = trim(start, edge(0, 1), [20, 1]);
    const outline = trim(withoutSide, edge(1), [15, 0]);

    expect(getClosedShapes(outline)).toMatchObject([
      {
        heights: [0, 0, expect.closeTo(-5), 0, 0, 0],
        type: 'polyline',
      },
    ]);
  });
});
