import { describe, expect, it } from 'vitest';

import { getWordFrame } from './getWordFrame';

describe('getWordFrame', () => {
  const ROW = { ascenders: 10, descenders: -9, row_height: 40 };

  it('is as high as the row, whatever the letters of the word', () => {
    expect(
      getWordFrame(
        {
          baseline: { has_baseline: true, x0: 100, x1: 200, y0: 299, y1: 301 },
          box: { x0: 100, x1: 200, y0: 280, y1: 300 },
          row: ROW,
        },
        [0.5, 0, 0, 0.5, 0, 0],
      ),
    ).toEqual({ angle: 0, height: 20, width: 50, x: 50, y: 134.5 });
  });

  it('turns with a row that goes down', () => {
    const frame = getWordFrame(
      {
        baseline: { has_baseline: true, x0: 300, x1: 299, y0: 100, y1: 200 },
        box: { x0: 300, x1: 320, y0: 100, y1: 200 },
        row: ROW,
      },
      [1, 0, 0, 1, 0, 0],
    );

    expect(frame).toMatchObject({ angle: 90, height: 40, width: 100, y: 100 });
    expect(frame.x).toBeCloseTo(330.5);
  });
});
