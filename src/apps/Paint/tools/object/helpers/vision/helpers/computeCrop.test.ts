import { describe, expect, it } from 'vitest';

import { computeCrop } from './computeCrop';

describe('computeCrop', () => {
  const canvas = { height: 1000, width: 2000 };

  it('shows the surroundings of a small selection at full size', () => {
    expect(
      computeCrop({ height: 50, width: 100, x: 950, y: 475 }, canvas, 512),
    ).toEqual({ height: 512, width: 512, x: 744, y: 244 });
  });

  it('stays in the canvas', () => {
    expect(
      computeCrop({ height: 100, width: 100, x: 1900, y: 0 }, canvas, 512),
    ).toEqual({ height: 512, width: 512, x: 1488, y: 0 });
  });

  it('is cut when the canvas is smaller', () => {
    expect(
      computeCrop({ height: 500, width: 400, x: 100, y: 100 }, canvas, 512),
    ).toEqual({ height: 1000, width: 1500, x: 0, y: 0 });
  });
});
