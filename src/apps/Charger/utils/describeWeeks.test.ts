import { describe, expect, it } from 'vitest';

import { type Charge } from '../interfaces';
import { describeWeeks } from './describeWeeks';
import { getCutHours } from './getCutHours';

const at = (day: number, hour: number, minute: number) =>
  new Date(2027, 0, day, hour, minute).getTime();
const charge: Charge = {
  id: 1,
  readings: [],
  start: 0,
  states: [],
  status: 'stopped',
};

describe('getCutHours', () => {
  it('needs two cuts at close hours', () => {
    expect(getCutHours([])).toBeUndefined();
    expect(getCutHours([at(1, 20, 4)])).toBeUndefined();
    expect(getCutHours([at(1, 20, 4), at(3, 9, 0)])).toBeUndefined();
    expect(
      getCutHours([at(1, 20, 4), at(3, 20, 11), at(5, 3, 0)]),
    ).toBeUndefined();
  });

  it('can go over midnight', () => {
    const hours = getCutHours([at(1, 23, 45), at(3, 0, 12)]);
    expect(hours?.startHour).toBeCloseTo(23 + 2 / 3);
    expect(hours?.endHour).toBeCloseTo(1 / 3);
  });

  it('always holds the cuts', () => {
    for (let minute = 0; minute < 24 * 60; minute++) {
      const hours = getCutHours([at(1, 0, minute), at(2, 0, minute)]);
      const startMinute = Math.round((hours?.startHour ?? NaN) * 60);
      const endMinute = Math.round((hours?.endHour ?? NaN) * 60) || 24 * 60;

      expect(startMinute).toBe(Math.floor(minute / 10) * 10);
      expect(endMinute).toBe(startMinute + 10);
    }
  });
});

describe('describeWeeks', () => {
  it('only concludes when the cuts share an hour', () => {
    const getTitle = (chargeCount: number, ...cutTimes: number[]) =>
      describeWeeks(Array(chargeCount).fill(charge) as Charge[], cutTimes)
        .title;

    expect(getTitle(0)).toBe('No charge in these two weeks');
    expect(getTitle(1)).toBe('The only charge did not cut out');
    expect(getTitle(5)).toBe('None of the 5 charges cut out');
    expect(getTitle(5, at(1, 20, 4))).toBe('One cut, on Fri 1 Jan at 20:04');
    expect(getTitle(5, at(1, 20, 4), at(3, 19, 27))).toBe(
      'Both cuts happened between 19:20 and 20:10',
    );
    expect(getTitle(5, at(1, 20, 4), at(3, 9, 0), at(4, 15, 0))).toBe(
      '3 cuts, at different hours',
    );
  });
});
