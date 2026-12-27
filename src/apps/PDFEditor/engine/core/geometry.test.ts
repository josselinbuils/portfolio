import { describe, expect, it } from 'vitest';

import {
  getFrameBox,
  getFrameMatrix,
  getPageMatrix,
  invert,
  multiply,
  transformPoint,
} from './geometry';

describe('geometry', () => {
  const pageBox = { bottom: 20, left: 10, right: 110, top: 220 };

  it.each([
    { corner: { x: 10, y: 220 }, rotation: 0 },
    { corner: { x: 10, y: 20 }, rotation: 1 },
    { corner: { x: 110, y: 20 }, rotation: 2 },
    { corner: { x: 110, y: 220 }, rotation: 3 },
  ])(
    'puts the corner shown at the top left at 0, 0 after $rotation quarter turns',
    ({ corner, rotation }) => {
      const { x, y } = transformPoint(
        getPageMatrix(pageBox, rotation, 1),
        corner,
      );
      expect(x).toBeCloseTo(0);
      expect(y).toBeCloseTo(0);
    },
  );

  it('applies the unit of the page', () => {
    expect(
      transformPoint(getPageMatrix(pageBox, 0, 2), { x: 110, y: 20 }),
    ).toEqual({ x: 200, y: 400 });
  });

  it('takes a frame to another one', () => {
    const from = { angle: 30, height: 10, width: 20, x: 5, y: 6 };
    const to = { angle: -45, height: 30, width: 5, x: 50, y: 60 };
    const matrix = multiply(invert(getFrameMatrix(from)), getFrameMatrix(to));
    const { x, y } = transformPoint(matrix, from);

    expect(x).toBeCloseTo(to.x);
    expect(y).toBeCloseTo(to.y);
  });

  it('gives the box around a turned frame', () => {
    const box = getFrameBox({ angle: 90, height: 10, width: 20, x: 50, y: 60 });

    expect(box.x).toBeCloseTo(40);
    expect(box.y).toBeCloseTo(60);
    expect(box.width).toBeCloseTo(10);
    expect(box.height).toBeCloseTo(20);
  });
});
