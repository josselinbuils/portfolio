import { describe, expect, it } from 'vitest';

import { createAxis } from './axis';

describe('createAxis', () => {
  // 0-19, 20-39, 40-89, hidden, hidden, 90-109, 110-114, 115-134
  const axis = createAxis(20, [
    [6, 5],
    [2, 50],
    [3, 0],
    [4, 0],
  ]);

  it('gives the offset and the size of an index', () => {
    expect([0, 2, 3, 4, 5, 6, 7, 8].map(axis.getOffset)).toEqual([
      0, 40, 90, 90, 90, 110, 115, 135,
    ]);
    expect([1, 2, 3, 6, 7].map(axis.getSize)).toEqual([20, 50, 0, 5, 20]);
  });

  it('finds the index at an offset, never a hidden one', () => {
    expect(
      [0, 19, 20, 40, 89, 90, 109, 110, 114, 115, 135].map(axis.getIndex),
    ).toEqual([0, 0, 1, 2, 2, 5, 5, 6, 6, 7, 8]);
  });

  it('works without any special size', () => {
    const plainAxis = createAxis(10, []);

    expect(plainAxis.getIndex(35)).toBe(3);
    expect(plainAxis.getOffset(3)).toBe(30);
  });
});
