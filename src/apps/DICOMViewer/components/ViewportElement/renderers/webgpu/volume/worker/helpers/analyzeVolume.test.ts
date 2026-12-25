import { describe, expect, it } from 'vitest';

import { analyzeVolume } from './analyzeVolume';

describe('analyzeVolume', () => {
  const AIR_HU = -1000;
  const SIZE = 96;
  const SPACING_MM = 2;

  type Tube = { hu: number; radius: number; x: number; y: number };

  /** Vertical tubes in a body of 80 voxels wide, in air. */
  function createScan(tubes: Tube[]): Int16Array {
    return Int16Array.from({ length: SIZE ** 3 }, (_, i) => {
      const [x, y] = [i % SIZE, Math.floor(i / SIZE) % SIZE];
      const isIn = (tube: Tube) =>
        Math.hypot(x - tube.x, y - tube.y) < tube.radius;

      return (
        [...tubes, { hu: 50, radius: 40, x: 48, y: 48 }].find(isIn)?.hu ??
        AIR_HU
      );
    });
  }

  function analyze(volume: Int16Array) {
    const { depth, labels, vessels } = analyzeVolume(volume, {
      dimensions: [SIZE, SIZE, SIZE],
      voxelSpacing: [SPACING_MM, SPACING_MM, SPACING_MM],
    });
    const half = SIZE / 2;
    const getLabels = (x: number, y: number) => {
      const i = ((24 * half + (y >> 1)) * half + (x >> 1)) * 2;
      return { blood: labels[i + 1], bone: labels[i] };
    };
    const getDepthMm = (x: number, y: number) =>
      (depth[(24 * (SIZE / 4) + (y >> 2)) * (SIZE / 4) + (x >> 2)] * 64) / 255;

    return { getDepthMm, getLabels, vessels };
  }

  const bone: Tube = { hu: 900, radius: 12, x: 48, y: 64 };

  it('finds the bones, and no contrast product without one', () => {
    const { getLabels, vessels } = analyze(createScan([bone]));

    expect(getLabels(48, 64)).toEqual({ blood: 0, bone: 255 });
    expect(getLabels(48, 30)).toEqual({ blood: 0, bone: 0 });
    expect(vessels).toBeUndefined();
  });

  it('finds the blood that a contrast product brightens', () => {
    const { getLabels, vessels } = analyze(
      createScan([bone, { hu: 160, radius: 6, x: 48, y: 36 }]),
    );

    expect(getLabels(48, 36)).toEqual({ blood: 255, bone: 0 });
    expect(getLabels(48, 64)).toEqual({ blood: 0, bone: 255 });
    expect(vessels?.minHU).toBeLessThan(160);
  });

  it('leaves out what is denser than blood, or close to the skin', () => {
    const { vessels } = analyze(
      createScan([
        bone,
        { hu: 230, radius: 6, x: 48, y: 36 },
        { hu: 160, radius: 3, x: 14, y: 48 },
      ]),
    );

    expect(vessels).toBeUndefined();
  });

  it('finds the arteries filled with a product denser than the bones', () => {
    const arteries = [24, 36, 60, 72].map((x) => ({
      hu: 1500,
      radius: 2,
      x,
      y: 36,
    }));
    const { getLabels, vessels } = analyze(createScan([bone, ...arteries]));

    expect(getLabels(36, 36).blood).toBeGreaterThan(200);
    expect(getLabels(36, 36).bone).toBeLessThan(50);
    expect(getLabels(48, 64)).toEqual({ blood: 0, bone: 255 });
    expect(vessels).toBeDefined();
  });

  it('measures the depth under the skin', () => {
    const { getDepthMm } = analyze(createScan([bone]));

    expect(getDepthMm(48, 28)).toBeGreaterThan(30);
    expect(getDepthMm(48, 28)).toBeLessThan(50);
    expect(getDepthMm(1, 1)).toBe(0);
  });

  it.each([
    { hasPart: () => true, name: 'in one piece' },
    {
      hasPart: (x: number, z: number) => (x < SIZE / 2 ? z < 60 : z > 40),
      name: 'in several pieces',
    },
  ])('turns a table $name into air', ({ hasPart }) => {
    const volume = createScan([bone]);
    const getVoxel = (x: number, y: number, z: number) =>
      (z * SIZE + y) * SIZE + x;

    for (let z = 0; z < SIZE; z++) {
      for (let x = 0; x < SIZE; x++) {
        if (hasPart(x, z)) {
          volume[getVoxel(x, 91, z)] = 200;
          volume[getVoxel(x, 92, z)] = 200;
        }
      }
    }
    analyze(volume);

    expect(volume[getVoxel(10, 92, 48)]).toBe(AIR_HU);
    expect(volume[getVoxel(48, 48, 48)]).toBe(50);
  });
});
