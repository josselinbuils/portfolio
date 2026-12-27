import { describe, expect, it } from 'vitest';

import { type Matrix } from '../../core/geometry';
import { getPictureFrame } from './getPictureFrame';

describe('getPictureFrame', () => {
  const upright = { angle: 0, height: 20, width: 40, x: 10, y: 5 };

  it.each<[string, Matrix]>([
    ['upright', [40, 0, 0, -20, 10, 25]],
    ['mirrored', [-40, 0, 0, -20, 50, 25]],
    ['on its side', [0, 20, 40, 0, 10, 5]],
  ])('gives an upright frame to a picture that is %s', (_, matrix) => {
    const frame = getPictureFrame(matrix);

    expect(Math.abs(frame.angle)).toBe(0);
    expect({ ...frame, angle: 0 }).toEqual(upright);
  });

  it('gives its angle to a picture that is turned', () => {
    const cos = Math.cos(Math.PI / 6);
    const sin = Math.sin(Math.PI / 6);
    const { angle, height, width, x, y } = getPictureFrame([
      40 * cos,
      40 * sin,
      20 * sin,
      -20 * cos,
      10,
      25,
    ]);

    expect(angle).toBeCloseTo(30);
    expect(height).toBeCloseTo(20);
    expect(width).toBeCloseTo(40);
    expect(x).toBeCloseTo(10 + 20 * sin);
    expect(y).toBeCloseTo(25 - 20 * cos);
  });
});
