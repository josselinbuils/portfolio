import { describe, expect, it } from 'vitest';

import {
  type Point2,
  type SketchContent,
  type SketchEntity,
  type SketchShape,
} from '../types/Feature';
import { roundCorner } from './roundCorner';
import { doFilletsFit, getFillets } from './sketchFillets';
import { getClosedShapes } from './sketchProfile';
import { trimSketch } from './trimSketch';

describe('roundCorner', () => {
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
  const round = (sketch: SketchContent, ...entities: SketchEntity[]) =>
    roundCorner(sketch, entities, 1);
  const setRadius = (
    { constraints = [], shapes }: SketchContent,
    value: number,
  ): SketchContent => ({
    constraints: constraints.map((constraint) =>
      constraint.type === 'size' ? { ...constraint, value } : constraint,
    ),
    shapes,
  });

  const RECTANGLE: SketchShape = {
    height: 20,
    type: 'rectangle',
    width: 40,
    x: 20,
    y: 10,
  };

  it('rounds the corner of a rectangle, which stays a rectangle', () => {
    const { index, sketch } = round({ shapes: [RECTANGLE] }, point(0));

    expect(index).toBe(0);
    expect(sketch.shapes).toEqual([RECTANGLE]);
    expect(getClosedShapes(setRadius(sketch, 4))).toEqual([
      {
        heights: [
          0,
          0,
          0,
          0,
          // The arc turns around a point that is inside of the rectangle
          expect.closeTo(-4 * (1 - Math.SQRT1_2)),
        ],
        points: [
          [expect.closeTo(4), 0],
          [40, 0],
          [40, 20],
          [0, 20],
          [0, expect.closeTo(4)],
        ],
        type: 'polyline',
      },
    ]);
  });

  it('gives the same corner from its two sides, once', () => {
    const { sketch } = round({ shapes: [RECTANGLE] }, point(0));

    expect(round(sketch, edge(0, 3), edge(0, 0))).toEqual({
      index: 0,
      sketch,
    });
    expect(round(sketch, point(0, 1)).index).toBe(1);
  });

  it('cuts and extends two lines up to their corner', () => {
    const shapes = [line([-3, 0], [30, 0]), line([0, 5], [0, 20])];
    const { index, sketch } = round({ shapes }, edge(0), edge(1));

    expect(sketch.shapes).toMatchObject([
      line([0, 0], [30, 0]),
      line([0, 0], [0, 20]),
    ]);
    expect(index).toBe(1);
    expect(sketch.constraints).toMatchObject([
      { entities: [point(0), point(1)], type: 'coincident' },
      { entities: [point(0), point(1)], measure: 'fillet', value: 5 },
    ]);
  });

  it('refuses parallel lines', () => {
    const shapes = [line([0, 0], [30, 0]), line([0, 5], [30, 5])];

    expect(() => round({ shapes }, edge(0), edge(1))).toThrow('parallel');
  });

  it('tells when the fillets of a side are too large for it', () => {
    let { sketch } = round({ shapes: [RECTANGLE] }, point(0));
    ({ sketch } = round(sketch, point(0, 3)));

    expect(doFilletsFit(setRadius(sketch, 10))).toBe(true);
    expect(doFilletsFit(setRadius(sketch, 10.1))).toBe(false);
    // They then share the side
    expect(
      getFillets(setRadius(sketch, 40)).map(({ ends }) => ends.flat()),
    ).toEqual([
      [10, 0, 0, 10].map((value) => expect.closeTo(value) as number),
      [0, 10, 10, 20].map((value) => expect.closeTo(value) as number),
    ]);
  });

  it('stays on its corner when another side is trimmed, and goes with it', () => {
    const { sketch } = round(
      { shapes: [RECTANGLE, line([10, -5], [10, 25])] },
      point(0),
    );
    const above = trimSketch(sketch, edge(0, 2), [30, 20]);

    expect(getFillets(above)).toHaveLength(1);
    expect(getFillets(trimSketch(above, edge(0), [5, 0]))).toHaveLength(0);
  });
});
