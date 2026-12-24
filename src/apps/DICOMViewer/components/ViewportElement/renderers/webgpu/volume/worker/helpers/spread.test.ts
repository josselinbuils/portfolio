import { describe, expect, it } from 'vitest';

import { spread } from './spread';

describe('spread', () => {
  it('dilates a mask in a box', () => {
    const mask = new Uint8Array(5 * 5);
    mask[12] = 1;
    spread(mask, [5, 5, 1], 1, [1, 2, 0]);

    expect([...mask]).toEqual(Array(5).fill([0, 1, 1, 1, 0]).flat());
  });

  it('erodes a mask, also from the border of the volume', () => {
    const mask = Uint8Array.from([1, 1, 1, 1, 0, 1, 1]);
    spread(mask, [7, 1, 1], 0, [1, 0, 0]);

    expect([...mask]).toEqual([0, 1, 1, 0, 0, 0, 0]);
  });
});
