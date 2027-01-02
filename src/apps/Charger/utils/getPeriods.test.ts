import { describe, expect, it } from 'vitest';

import { getDays, getPeriods } from './getPeriods';

const at = (day: number, hour: number, minute = 0) =>
  new Date(2027, 0, day, hour, minute).getTime();

describe('getPeriods', () => {
  it('follows the states, up to now', () => {
    expect(
      getPeriods(
        {
          silences: [],
          states: [
            { name: 'Available', time: at(1, 8) },
            { name: 'Preparing', time: at(1, 9) },
            { name: 'Charging', time: at(1, 10) },
          ],
        },
        at(1, 12),
        at(1, 12),
      ),
    ).toEqual([
      { end: at(1, 10), kind: 'plugged', start: at(1, 9) },
      { end: at(1, 12), kind: 'charging', start: at(1, 10) },
    ]);
  });

  it('claims nothing about the silences', () => {
    const states = [{ name: 'Charging', time: at(1, 8) }];

    expect(
      getPeriods(
        { silences: [{ end: at(1, 10), start: at(1, 9) }], states },
        at(1, 11),
        at(1, 12),
      ),
    ).toEqual([
      { end: at(1, 9), kind: 'charging', start: at(1, 8) },
      { end: at(1, 10), kind: 'silent', start: at(1, 9) },
      { end: at(1, 11), kind: 'charging', start: at(1, 10) },
      { end: at(1, 12), kind: 'silent', start: at(1, 11) },
    ]);
  });
});

describe('getDays', () => {
  it('cuts the periods at midnight', () => {
    const days = getDays(
      [{ end: at(2, 6, 30), kind: 'charging', start: at(1, 22) }],
      at(1, 12),
      at(2, 12),
      14,
    );
    // Without the days before the log
    expect(days).toEqual([
      {
        periods: [{ endHour: 24, kind: 'charging', startHour: 22 }],
        time: at(1, 0),
      },
      {
        periods: [{ endHour: 6.5, kind: 'charging', startHour: 0 }],
        time: at(2, 0),
      },
    ]);
  });

  it('ends today', () => {
    const days = getDays([], 0, at(20, 12), 14);
    expect(days).toHaveLength(14);
    expect(days.at(-1)?.time).toBe(at(20, 0));
  });
});
