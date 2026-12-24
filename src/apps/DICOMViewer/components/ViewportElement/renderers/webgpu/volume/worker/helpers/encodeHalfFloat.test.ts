import { describe, expect, it } from 'vitest';

import { encodeHalfFloat } from './encodeHalfFloat';

describe('encodeHalfFloat', () => {
  it('gives the bits of the closest float', () => {
    for (const value of [0, 1, -1, 40, -1000, 2047, 2051, 3071, -4095]) {
      const [expected] = new Uint16Array(new Float16Array([value]).buffer);

      expect(encodeHalfFloat(value)).toBe(expected);
    }
  });
});
