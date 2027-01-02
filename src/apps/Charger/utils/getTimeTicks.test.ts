import { describe, expect, it } from 'vitest';

import { formatHour } from './format';
import { getTimeTicks } from './getTimeTicks';

const at = (hour: number, minute: number) =>
  new Date(2027, 0, 2, hour, minute, 7).getTime();
const getHours = (...args: Parameters<typeof getTimeTicks>) =>
  getTimeTicks(...args).map(formatHour);

describe('getTimeTicks', () => {
  it('uses round times within the span', () => {
    expect(getHours(at(18, 53), at(20, 9), 6)).toEqual([
      '19:00',
      '19:15',
      '19:30',
      '19:45',
      '20:00',
    ]);
    expect(getHours(at(18, 53), at(20, 9), 2)).toEqual(['19:00', '20:00']);
    expect(getHours(at(22, 30), at(22, 33), 6)).toEqual([
      '22:31',
      '22:32',
      '22:33',
    ]);
    expect(getHours(at(20, 0), at(20, 0), 6)).toEqual([]);
  });
});
