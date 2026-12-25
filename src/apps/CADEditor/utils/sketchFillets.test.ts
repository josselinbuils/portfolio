import { describe, expect, it } from 'vitest';

import { type SketchContent, type SketchEntity } from '../types/Feature';
import { findFilletAt, getFillets, isPartOf } from './sketchFillets';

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

  it('finds a fillet on its arc, not on what it replaces', () => {
    const middle = 4 - 4 * Math.SQRT1_2;

    expect(findFilletAt(fillets, [middle, middle], 0.1)).toBe(fillet);
    expect(findFilletAt(fillets, [0, 0], 1)).toBeUndefined();
    expect(findFilletAt(fillets, [10, 0], 1)).toBeUndefined();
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
