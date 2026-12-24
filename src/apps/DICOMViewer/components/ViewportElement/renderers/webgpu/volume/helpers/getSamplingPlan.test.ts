import { describe, expect, it } from 'vitest';

import { getSamplingPlan } from './getSamplingPlan';

describe('getSamplingPlan', () => {
  it('takes all the samples in one go on a fast GPU', () => {
    expect(getSamplingPlan(20, 256)).toEqual({
      bands: 1,
      samples: 256,
      scale: 1,
    });
  });

  it('takes fewer samples, by parts, on a slower one', () => {
    expect(getSamplingPlan(100, 256)).toEqual({
      bands: 5,
      samples: 100,
      scale: 1,
    });
  });

  it('reduces the image when even the fewest samples are too slow', () => {
    const { bands, samples, scale } = getSamplingPlan(400, 256);

    expect(samples).toBe(48);
    expect(scale).toBeCloseTo(0.72, 2);
    expect(bands).toBe(9);
    expect(getSamplingPlan(10_000, 256).scale).toBe(0.5);
  });

  it('never takes more samples than the view needs', () => {
    expect(getSamplingPlan(100, 16)).toEqual({
      bands: 5,
      samples: 16,
      scale: 1,
    });
  });
});
