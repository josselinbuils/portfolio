import { describe, expect, it } from 'vitest';

import { CIRCUIT } from './circuit';

describe('Track', () => {
  it('finds where a vehicle is', () => {
    for (const spot of [
      { distance: 12, offset: 3 },
      { distance: 411, offset: -5 },
      { distance: 2 * CIRCUIT.length + 905, offset: 0 },
    ]) {
      const { distance, offset } = CIRCUIT.locate(
        CIRCUIT.getPlace(spot),
        spot.distance - 9,
      );

      expect(distance).toBeCloseTo(spot.distance, 0);
      expect(offset).toBeCloseTo(spot.offset, 0);
    }
  });

  it('is closed', () => {
    const start = CIRCUIT.getPlace({ distance: 0, offset: 2 });
    const end = CIRCUIT.getPlace({ distance: CIRCUIT.length, offset: 2 });

    expect(end.x).toBeCloseTo(start.x);
    expect(end.z).toBeCloseTo(start.z);
  });
});
