import { describe, expect, it } from 'vitest';

import { getUndoMax } from './getUndoMax';

describe('getUndoMax', () => {
  it.each([
    ['a window-sized drawing', 1000 * 600 * 4, 40],
    ['a 12-megapixel photo', 4000 * 3000 * 4, 8],
    ['an image larger than the budget', 15_000 * 10_000 * 4, 1],
  ])('keeps enough steps for %s', (_, stepBytes, expected) => {
    expect(getUndoMax(stepBytes)).toBe(expected);
  });
});
