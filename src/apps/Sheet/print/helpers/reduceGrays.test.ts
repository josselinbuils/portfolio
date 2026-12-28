import { describe, expect, it } from 'vitest';

import { reducePixels } from './reduceGrays';

describe('reducePixels', () => {
  function reduce(...levels: number[]): number[] {
    const pixels = Uint32Array.from(
      levels,
      (level) => 0xff_00_00_00 + level * 0x01_01_01,
    );

    reducePixels(pixels);
    return Array.from(pixels, (pixel) => pixel & 0xff);
  }

  it('only changes the edges of the letters', () => {
    expect(reduce(255, 200, 0, 90, 255)).toEqual([255, 204, 0, 85, 255]);
    expect(reduce(255, 247, 247, 247, 255)).toEqual([255, 247, 247, 247, 255]);
  });

  it('keeps the colors', () => {
    const pixels = Uint32Array.of(0xff_ff_ff_ff, 0xff_10_20_33, 0xff_00_00_00);

    reducePixels(pixels);
    expect([...pixels]).toEqual([0xff_ff_ff_ff, 0xff_10_20_33, 0xff_00_00_00]);
  });
});
