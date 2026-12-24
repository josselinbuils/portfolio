import { describe, expect, it } from 'vitest';

import { type SketchShape } from '../types/Feature';
import { getNestingDepths } from './sketchProfile';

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
