import { describe, expect, it } from 'vitest';

import { createScale, type ScaleOptions } from './createScale';

describe('createScale', () => {
  const OPTIONS: ScaleOptions = {
    hasZero: false,
    isReversed: false,
    tickCount: 6,
  };

  it('goes from zero to a rounded value', () => {
    const { getRatio, ticks } = createScale([12, 87], OPTIONS);

    expect(ticks).toEqual([0, 20, 40, 60, 80, 100]);
    expect(getRatio(50)).toBe(0.5);
  });

  it('leaves zero when the values are far from it, unless there are bars', () => {
    expect(createScale([1000, 1010], OPTIONS).min).toBe(995);
    expect(createScale([1000, 1010], { ...OPTIONS, hasZero: true }).min).toBe(
      0,
    );
  });

  it('has room for the values on both sides of zero', () => {
    expect(createScale([-3, 8], OPTIONS).ticks).toEqual([-5, 0, 5, 10]);
  });

  it('keeps the bounds and the step of the file', () => {
    const { getRatio, ticks } = createScale([12, 87], {
      ...OPTIONS,
      isReversed: true,
      max: 90,
      min: 10,
      step: 40,
    });

    expect(ticks).toEqual([10, 50, 90]);
    expect(getRatio(90)).toBe(0);
  });

  it('has the powers of a logarithmic axis', () => {
    const { getRatio, ticks } = createScale([3, 900], {
      ...OPTIONS,
      logBase: 10,
    });

    expect(ticks.map(Math.round)).toEqual([1, 10, 100, 1000]);
    expect(getRatio(10)).toBeCloseTo(1 / 3);
  });

  it('still has an axis without any value', () => {
    expect(createScale([], OPTIONS)).toMatchObject({ max: 1.2, min: 0 });
  });
});
