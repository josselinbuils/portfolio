import { describe, expect, it } from 'vitest';

import { clearPaper } from './removePaper';

describe('clearPaper', () => {
  const INK = [20, 30, 120, 255];
  const PAPER = [205, 200, 190, 255];

  it('only keeps the ink of a photo', () => {
    const pixels = new Uint8ClampedArray([
      ...PAPER,
      ...PAPER,
      ...INK,
      ...PAPER,
    ]);

    expect(clearPaper(pixels)).toBe(true);
    expect([3, 7, 11, 15].map((index) => pixels[index])).toEqual([
      0, 0, 255, 0,
    ]);
    expect(Array.from(pixels.slice(8, 11))).toEqual(INK.slice(0, 3));
  });

  it('leaves a picture that is already cut out', () => {
    expect(clearPaper(new Uint8ClampedArray([...INK, 0, 0, 0, 0]))).toBe(false);
  });
});
