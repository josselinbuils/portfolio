import { describe, expect, it } from 'vitest';

import { resizeFrame } from './resizeFrame';

describe('resizeFrame', () => {
  const FRAME = { angle: 0, height: 50, width: 100, x: 10, y: 20 };

  it('keeps the opposite corner in place', () => {
    expect(resizeFrame(FRAME, { x: 0, y: 0 }, { x: 10, y: -5 }, false)).toEqual(
      { angle: 0, height: 55, width: 90, x: 20, y: 15 },
    );
  });

  it('only changes the side that is moved', () => {
    expect(
      resizeFrame(FRAME, { x: 1, y: 0.5 }, { x: 10, y: 30 }, false),
    ).toEqual({ ...FRAME, width: 110 });
  });

  it('keeps the ratio', () => {
    expect(resizeFrame(FRAME, { x: 1, y: 1 }, { x: 100, y: 0 }, true)).toEqual({
      ...FRAME,
      height: 100,
      width: 200,
    });
  });

  it('follows a frame that is turned', () => {
    const { height, width, x, y } = resizeFrame(
      { ...FRAME, angle: 90 },
      { x: 0, y: 0.5 },
      { x: 40, y: 0 },
      false,
    );

    expect([height, width]).toEqual([50, 60]);
    expect(x).toBeCloseTo(10);
    expect(y).toBeCloseTo(60);
  });

  it('stays large enough to be taken again', () => {
    expect(
      resizeFrame(FRAME, { x: 1, y: 1 }, { x: -500, y: -500 }, false),
    ).toEqual({ ...FRAME, height: 4, width: 4 });
  });
});
