import { describe, expect, it } from 'vitest';

import { type Figures } from '../engine/figures';
import { getPower } from './getPower';

describe('getPower', () => {
  const figures = { drag: 0.5, mass: 1000, power: 100_000 } as Figures;

  it('should push to gain speed, and against the air and the road', () => {
    expect(getPower(20, 2, figures)).toBeCloseTo(0.47);
    expect(getPower(20, 0, figures)).toBeCloseTo(0.07);
  });

  it('should charge the battery when it brakes', () => {
    expect(getPower(20, -2, figures)).toBeCloseTo(-0.33);
  });

  it('should stay in its limits', () => {
    expect(getPower(40, 9, figures)).toBe(1);
    expect(getPower(40, -9, figures)).toBe(-1);
  });
});
