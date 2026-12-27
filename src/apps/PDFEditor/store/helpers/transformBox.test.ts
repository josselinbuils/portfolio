import { describe, expect, it } from 'vitest';

import { transformBox } from './transformBox';

describe('transformBox', () => {
  const createBox = (x: number, y: number, width: number, height: number) => ({
    height,
    width,
    x,
    y,
  });

  it('keeps the place in what is moved and resized', () => {
    expect(
      transformBox(
        createBox(20, 30, 10, 10),
        createBox(10, 10, 100, 40),
        createBox(0, 0, 200, 20),
      ),
    ).toEqual(createBox(20, 10, 20, 5));
  });

  it('moves a flat line', () => {
    expect(
      transformBox(
        createBox(10, 10, 100, 0),
        createBox(10, 10, 100, 0),
        createBox(15, 20, 50, 0),
      ),
    ).toEqual(createBox(15, 20, 50, 0));
  });
});
