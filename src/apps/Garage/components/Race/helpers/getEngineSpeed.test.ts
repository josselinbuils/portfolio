import { describe, expect, it } from 'vitest';

import { getEngineSpeed } from './getEngineSpeed';

describe('getEngineSpeed', () => {
  it('goes up with the speed, then down with the next gear', () => {
    const [stopped, first, endOfFirst, second] = [0, 30, 51, 54].map((speed) =>
      getEngineSpeed(speed / 3.6),
    );

    expect(stopped).toBe(900);
    expect(first).toBeGreaterThan(stopped);
    expect(endOfFirst).toBeGreaterThan(first);
    expect(second).toBeLessThan(endOfFirst);
  });
});
