import { describe, expect, it } from 'vitest';

import { resizeBox } from './resizeBox';

describe('resizeBox', () => {
  const area = { height: 900, width: 1400 };
  const box = { height: 400, left: 200, top: 100, width: 600 };
  const limits = { area, minHeight: 300, minWidth: 500 };

  it('moves the dragged sides only', () => {
    expect(resizeBox(box, { x: 1, y: 1 }, { x: 50, y: 20 }, limits)).toEqual({
      ...box,
      height: 420,
      width: 650,
    });
    expect(
      resizeBox(box, { x: -1, y: -1 }, { x: -50, y: -20 }, limits),
    ).toEqual({ height: 420, left: 150, top: 80, width: 650 });
    expect(resizeBox(box, { x: 0, y: 1 }, { x: 50, y: 20 }, limits)).toEqual({
      ...box,
      height: 420,
    });
  });

  it('stops at the minimum size without moving the other sides', () => {
    expect(
      resizeBox(box, { x: -1, y: -1 }, { x: 999, y: 999 }, limits),
    ).toEqual({ height: 300, left: 300, top: 200, width: 500 });
  });

  it('stays in the area and under the maximum size', () => {
    const distance = { x: -999, y: -999 };

    expect(resizeBox(box, { x: -1, y: -1 }, distance, limits)).toEqual({
      height: 500,
      left: 0,
      top: 0,
      width: 800,
    });
    expect(
      resizeBox(box, { x: -1, y: 0 }, distance, { ...limits, maxWidth: 700 }),
    ).toEqual({ ...box, left: 100, width: 700 });
  });

  it('starts from the size of a window under its minimum', () => {
    const half = { height: 900, left: 0, top: 0, width: 450 };

    expect(resizeBox(half, { x: 1, y: 0 }, { x: -10, y: 0 }, limits)).toEqual(
      half,
    );
  });

  it('keeps the ratio of the content from any side', () => {
    const content = { frame: { height: 20, width: 0 }, ratio: 2 };
    const start = { height: 320, left: 200, top: 100, width: 600 };
    const resize = (x: number, y: number, distance: number) =>
      resizeBox(
        start,
        { x, y },
        { x: distance * x, y: distance * y },
        { ...limits, content, minHeight: 270 },
      );

    expect(resize(1, 0, 100)).toEqual({ ...start, height: 370, width: 700 });
    expect(resize(0, -1, 50)).toEqual({
      height: 370,
      left: 200,
      top: 50,
      width: 700,
    });
    // The top is reached before the width is
    expect(resize(1, -1, 900)).toEqual({
      height: 420,
      left: 200,
      top: 0,
      width: 800,
    });
    expect(resize(0, 1, -900)).toEqual({ ...start, height: 270, width: 500 });
  });
});
