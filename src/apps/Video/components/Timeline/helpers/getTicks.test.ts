import { describe, expect, it } from 'vitest';

import { getTicks } from './getTicks';

describe('getTicks', () => {
  const show = (duration: number, pixelsPerSecond: number) =>
    getTicks(duration, pixelsPerSecond).map(({ isLong, time }) =>
      isLong ? `${time}!` : `${time}`,
    );

  it('writes as many times as there is room for', () => {
    expect(show(4, 54)).toEqual(['0!', '1', '2!', '3', '4!']);
    expect(show(1, 120)).toEqual(['0!', '0.5', '1!']);
    expect(show(130, 2)).toEqual([
      '0!',
      '10',
      '20',
      '30',
      '40',
      '50',
      '60!',
      '70',
      '80',
      '90',
      '100',
      '110',
      '120!',
      '130',
    ]);
  });
});
