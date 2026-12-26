import { describe, expect, it } from 'vitest';

import { getTissueThreshold, normalizeMR } from './normalizeMR';

describe('normalizeMR', () => {
  const AIR_HU = -1000;
  const BLACK_HU = -160;
  const SKIN_HU = -250;
  const WHITE_HU = 240;
  const SIZE = 48;
  const FRAME_COUNT = 16;

  /** A head in the noise, with its scalp, its dark skull and its brain. */
  function createScan(gain: number): Int16Array {
    return Int16Array.from({ length: SIZE ** 2 * FRAME_COUNT }, (_, i) => {
      const x = i % SIZE;
      const y = Math.floor(i / SIZE) % SIZE;
      const z = Math.floor(i / SIZE ** 2);
      const radius = Math.hypot(x - 24, y - 24, (z - 8) * 3);
      const noise = (i * 7919) % 13;
      const isGhost = x < 5 && y < 5;

      if (radius < 12) {
        return 120 * gain;
      }
      return (radius < 15 || (radius > 21 && !isGhost) ? noise : 60) * gain;
    });
  }

  // The values depend on the scanner
  it.each([1, 20])('finds the head and its greys (x %i)', (gain) => {
    const volume = normalizeMR(createScan(gain), {
      dimensions: [SIZE, SIZE, FRAME_COUNT],
      slicesPerFrame: 3,
      voxelSpacing: [2, 2, 6],
    });
    const getValue = (x: number, y = 24, z = 24) =>
      volume[(z * SIZE + y) * SIZE + x];

    expect(volume).toHaveLength(SIZE ** 2 * 46);
    // The noise and the ghost
    expect(getValue(45, 45)).toBe(AIR_HU);
    expect(getValue(2, 2)).toBe(AIR_HU);
    // The scalp, the skull and the brain
    expect(getValue(24, 42)).toBeGreaterThan(BLACK_HU);
    expect(getValue(24, 37)).toBeGreaterThanOrEqual(BLACK_HU);
    expect(getValue(24, 37)).toBeLessThan(-100);
    expect(getValue(24)).toBe(WHITE_HU);
  });

  it('follows the shape of the head between two frames', () => {
    const volume = normalizeMR(createScan(1), {
      dimensions: [SIZE, SIZE, FRAME_COUNT],
      slicesPerFrame: 3,
      voxelSpacing: [2, 2, 6],
    });
    const areas = [36, 37, 38, 39].map(
      (z) =>
        volume
          .subarray(z * SIZE ** 2, (z + 1) * SIZE ** 2)
          .filter((value) => value > SKIN_HU).length,
    );

    expect(areas).toEqual(areas.toSorted((a, b) => b - a));
    expect(new Set(areas).size).toBe(areas.length);
  });

  it('separates the air from the skin, which is dimmer than the brain', () => {
    const threshold = getTissueThreshold(Float32Array.from(createScan(1)));

    expect(threshold).toBeGreaterThan(12);
    expect(threshold).toBeLessThan(60);
  });
});
