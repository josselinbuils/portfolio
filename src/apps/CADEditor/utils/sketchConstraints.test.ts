import { describe, expect, it } from 'vitest';

import { type SketchEntity, type SketchShape } from '../types/Feature';
import {
  canConstrain,
  createConstraints,
  getSizeEntities,
  removeShapes,
} from './sketchConstraints';

describe('sketchConstraints', () => {
  const createLine = (y: number): SketchShape => ({
    points: [
      [0, y],
      [10, y],
    ],
    type: 'line',
  });
  const edge = (shape: number): SketchEntity => ({
    index: 0,
    kind: 'edge',
    shape,
  });
  const point = (shape: number): SketchEntity => ({
    ...edge(shape),
    kind: 'point',
  });
  const whole = (shape: number): SketchEntity => ({
    ...edge(shape),
    kind: 'shape',
  });

  const SHAPES: SketchShape[] = [
    createLine(0),
    { diameter: 4, type: 'circle', x: 0, y: 0 },
    createLine(5),
    createLine(8),
    { height: 5, type: 'rectangle', width: 5, x: 0, y: 0 },
  ];

  it('puts the entities in the order the constraint expects', () => {
    expect(createConstraints('tangent', [edge(0), edge(1)], SHAPES)).toEqual([
      { entities: [edge(1), edge(0)], type: 'tangent' },
    ]);
  });

  it('applies to each entity, or between the first one and the others', () => {
    const lines = [edge(0), edge(2), edge(3)];

    expect(createConstraints('horizontal', lines, SHAPES)).toEqual(
      lines.map((line) => ({ entities: [line], type: 'horizontal' })),
    );
    expect(createConstraints('equal', lines, SHAPES)).toEqual([
      { entities: [edge(0), edge(2)], type: 'equal' },
      { entities: [edge(0), edge(3)], type: 'equal' },
    ]);
  });

  it('does not apply to entities that do not suit', () => {
    expect(createConstraints('parallel', [edge(0)], SHAPES)).toEqual([]);
    expect(createConstraints('fix', [], SHAPES)).toEqual([]);
  });

  it('tells which entities can start or complete a constraint', () => {
    expect(canConstrain('tangent', [edge(0)], SHAPES)).toBe(true);
    expect(canConstrain('tangent', [edge(0), edge(1)], SHAPES)).toBe(true);
    expect(canConstrain('tangent', [edge(0), edge(2)], SHAPES)).toBe(false);
    expect(canConstrain('tangent', [point(0)], SHAPES)).toBe(false);
  });

  it('only sizes a whole shape when it has a single edge', () => {
    expect(getSizeEntities(SHAPES, [whole(1)])).toEqual([edge(1)]);
    expect(getSizeEntities(SHAPES, [whole(4)])).toBeUndefined();
  });

  it('removes the constraints of the removed shapes and keeps the others', () => {
    const { constraints, shapes } = removeShapes(
      {
        constraints: [
          { entities: [point(1), point(0)], type: 'coincident' },
          { entities: [edge(0), edge(3)], type: 'parallel' },
        ],
        id: 'sketch',
        name: 'Sketch',
        offset: 0,
        plane: 'XY',
        shapes: SHAPES,
        type: 'sketch',
      },
      [1, 2],
    );
    expect(shapes).toEqual([SHAPES[0], SHAPES[3], SHAPES[4]]);
    expect(constraints).toEqual([
      { entities: [edge(0), edge(1)], type: 'parallel' },
    ]);
  });
});
