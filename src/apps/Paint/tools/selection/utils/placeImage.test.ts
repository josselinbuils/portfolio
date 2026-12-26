import { describe, expect, it } from 'vitest';

import { placeImage } from './placeImage';

describe('placeImage', () => {
  const canvas = { height: 100, width: 200 };

  it.each([
    ['around the point', [40, 20], [100, 50], [40, 20, 80, 40]],
    ['inside the canvas', [40, 20], [195, -30], [40, 20, 160, 0]],
    ['reduced to the canvas', [800, 200], [100, 50], [200, 50, 0, 25]],
    ['with one pixel at least', [4000, 2], [100, 50], [200, 1, 0, 50]],
  ])('puts it %s', (_, size, point, expected) => {
    const { height, width, x, y } = placeImage(
      { height: size[1], width: size[0] },
      { x: point[0], y: point[1] },
      canvas,
    );

    expect([width, height, x, y]).toEqual(expected);
  });
});
