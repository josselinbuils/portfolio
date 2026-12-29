import { describe, expect, it } from 'vitest';

import {
  type Point2,
  type SketchEntity,
  type SketchShape,
} from '../../../types/Feature';
import { type ConstraintType } from '../../../utils/sketchConstraints';
import { type CatchOptions, catchPoint } from './catchPoint';

describe('catchPoint', () => {
  const shapes: SketchShape[] = [
    { height: 40, type: 'rectangle', width: 60, x: 0, y: 0.3 },
    {
      points: [
        [100, 0],
        [130, 40],
      ],
      type: 'line',
    },
    { diameter: 20, type: 'circle', x: 200, y: 0 },
  ];
  const right: SketchEntity = { index: 1, kind: 'edge', shape: 0 };
  const slanted: SketchEntity = { index: 0, kind: 'edge', shape: 1 };
  const circle: SketchEntity = { index: 0, kind: 'edge', shape: 2 };
  const center: Point2 = [40, 9];

  it.each<{
    entity?: SketchEntity;
    expected: Point2;
    more?: Partial<CatchOptions>;
    name: string;
    pointer: Point2;
    types: ConstraintType[];
  }>([
    {
      expected: [70, 10],
      name: 'stays on the grid without anything around',
      pointer: [70.2, 9.8],
      types: [],
    },
    {
      entity: right,
      expected: [30, 9],
      name: 'stays on the grid along a straight edge',
      pointer: [31.4, 9.2],
      types: ['coincident'],
    },
    {
      entity: slanted,
      expected: [106.36, 8.48],
      name: 'goes to the closest place of another edge',
      pointer: [107, 8],
      types: ['coincident'],
    },
    {
      entity: right,
      expected: [30, 0.3],
      name: 'prefers the middle of a line',
      pointer: [31, 1.5],
      types: ['midpoint'],
    },
    {
      entity: right,
      expected: [30, 9.7],
      more: { start: [0, 9.7] },
      name: 'keeps a line horizontal where it meets an edge',
      pointer: [31, 10.5],
      types: ['coincident'],
    },
    {
      entity: circle,
      expected: [200 - Math.sqrt(75), 5],
      more: { start: [0, 5] },
      name: 'keeps a line horizontal where it meets a circle',
      pointer: [191.5, 5.4],
      types: ['coincident'],
    },
    {
      expected: [123, 14],
      more: { start: [115, 20] },
      name: 'leaves a line at a right angle, at a round distance',
      pointer: [123.5, 14.5],
      types: ['perpendicular'],
    },
    {
      entity: right,
      expected: [30, 9],
      more: { center },
      name: 'makes a circle touch a line',
      pointer: [31.2, 10],
      types: ['tangent'],
    },
    {
      entity: right,
      expected: [31, 19],
      more: { center },
      name: 'lets a circle cross a line',
      pointer: [31.2, 19],
      types: [],
    },
  ])('$name', ({ entity, expected: [x, y], more, pointer, types }) => {
    const caught = catchPoint(shapes, entity, pointer, {
      gridStep: 1,
      tolerance: 2,
      ...more,
    });
    expect(caught.point[0]).toBeCloseTo(x);
    expect(caught.point[1]).toBeCloseTo(y);
    expect(caught.types).toEqual(types);
  });
});
