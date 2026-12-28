import { describe, expect, it } from 'vitest';

import { getKnobLevel } from './getKnobLevel';

describe('getKnobLevel', () => {
  it.each([
    { level: 50, name: 'top', x: 0, y: -10 },
    { level: 20, name: 'left', x: -10, y: 0 },
    { level: 80, name: 'right', x: 10, y: 0 },
    { level: 0, name: 'bottom left', x: -2, y: 10 },
    { level: 100, name: 'bottom right', x: 2, y: 10 },
  ])('gives $level at the $name', ({ level, x, y }) => {
    expect(getKnobLevel(x, y)).toBe(level);
  });
});
