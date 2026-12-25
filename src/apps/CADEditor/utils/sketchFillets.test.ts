import { describe, expect, it } from 'vitest';

import {
  type Point2,
  type SketchContent,
  type SketchEntity,
} from '../types/Feature';
import { findPartAt, getFillets, isPartOf } from './sketchFillets';

describe('sketchFillets', () => {
  const corner: SketchEntity = { index: 0, kind: 'point', shape: 0 };
  const sketch: SketchContent = {
    constraints: [
      {
        entities: [corner],
        measure: 'fillet',
        offset: [0, 0],
        type: 'size',
        value: 4,
      },
    ],
    shapes: [
      {
        points: [
          [0, 0],
          [20, 0],
          [20, 20],
          [0, 20],
        ],
        type: 'polyline',
      },
    ],
  };
  const fillets = getFillets(sketch);
  const [fillet] = fillets;

  function find(...point: Point2) {
    return findPartAt(sketch.shapes, fillets, point, 1, () => true);
  }

  it('finds a fillet on its arc, next to its lines', () => {
    const middle = 4 - 4 * Math.SQRT1_2;

    expect(find(middle, middle)).toBe(fillet);
    expect(find(4.5, 0)).toEqual({ index: 0, kind: 'edge', shape: 0 });
    expect(find(0, 4.5)).toEqual({ index: 3, kind: 'edge', shape: 0 });
  });

  it('finds nothing where a corner was rounded', () => {
    expect(find(1, 0)).toBeUndefined();
    expect(find(20, 0)).toEqual({ index: 1, kind: 'point', shape: 0 });
  });

  it('keeps a fillet apart from its lines and its corner', () => {
    expect(isPartOf(fillet, fillet)).toBe(true);
    expect(isPartOf(corner, fillet)).toBe(false);

    for (const entity of [corner, ...fillet.lines]) {
      expect(isPartOf(fillet, entity)).toBe(false);
    }
    expect(isPartOf(fillet, { index: 0, kind: 'shape', shape: 0 })).toBe(true);
  });
});
