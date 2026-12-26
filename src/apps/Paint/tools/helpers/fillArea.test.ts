import { describe, expect, it } from 'vitest';

import { fillArea } from './fillArea';

describe('fillArea', () => {
  type Rgba = [number, number, number, number];

  const RED: Rgba = [255, 0, 0, 255];

  /** Fills a row of pixels from the first one. */
  function fillRow(...pixels: Rgba[]): number[][] {
    const width = pixels.length;
    const data = fillArea(
      Uint8ClampedArray.from(pixels.flat()),
      { height: 1, width, x: 0, y: 0 },
      RED,
      1,
    );
    return pixels.map((_, index) => [
      ...data.subarray(index * 4, index * 4 + 4),
    ]);
  }

  function gray(value: number): Rgba {
    return [value, value, value, 255];
  }

  it('gives the color to the background seen through a smooth edge', () => {
    expect(
      fillRow(gray(255), gray(204), gray(51), gray(0), gray(204), gray(255)),
    ).toEqual([
      RED,
      [204, 0, 0, 255],
      [51, 0, 0, 255],
      gray(0),
      gray(204),
      gray(255),
    ]);
  });

  it('does not cross a thin line', () => {
    const line = [gray(240), gray(255), gray(255)];

    expect(fillRow(gray(255), gray(255), ...line)).toEqual([RED, RED, ...line]);
  });

  it('fills the transparent part of a smooth edge', () => {
    expect(fillRow([0, 0, 0, 0], [0, 0, 255, 51], [0, 0, 255, 255])).toEqual([
      RED,
      [204, 0, 51, 255],
      [0, 0, 255, 255],
    ]);
  });
});
