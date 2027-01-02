import { describe, expect, it } from 'vitest';

import { type Charge, type Entry } from '../interfaces';
import { groupEntries } from './groupEntries';

const MINUTE_MS = 60 * 1000;
const START = new Date(2027, 0, 2, 12).getTime();

const makeCharge = (id: number, start: number, end?: number): Charge => ({
  end: end === undefined ? undefined : START + end * MINUTE_MS,
  id,
  readings: [],
  start: START + start * MINUTE_MS,
  states: [],
  status: end === undefined ? 'running' : 'stopped',
});
const makeEntry = (minute: number, changes: Partial<Entry> = {}): Entry => ({
  detail: '',
  from: 'charger',
  id: minute,
  kind: 'state',
  level: 'info',
  records: [],
  time: START + minute * MINUTE_MS,
  title: String(minute),
  ...changes,
});
const group = (entries: Entry[], charges: Charge[]) =>
  groupEntries(entries, charges).map(({ charge, rows }) => [
    charge?.id,
    rows.map((row) => row.map(({ id }) => id)),
  ]);

describe('groupEntries', () => {
  it('puts what is around a charge with it', () => {
    expect(
      group(
        [40, 34, 30, 10, -4, -10].map((minute) => makeEntry(minute)),
        [makeCharge(1, 0, 30)],
      ),
    ).toEqual([
      [undefined, [[40]]],
      [1, [[34], [30], [10], [-4]]],
      [undefined, [[-10]]],
    ]);
  });

  it('splits what is between two close charges', () => {
    expect(
      group(
        [35, 32, 30.5, 30].map((minute) => makeEntry(minute)),
        [makeCharge(2, 34), makeCharge(1, 0, 30)],
      ),
    ).toEqual([
      [2, [[35], [32]]],
      [1, [[30.5], [30]]],
    ]);
  });

  it('splits the days, and puts the same ones together', () => {
    const same = { title: 'Same' };
    expect(
      group(
        [
          makeEntry(30, same),
          makeEntry(20, same),
          makeEntry(10, { ...same, detail: 'Other' }),
          makeEntry(-24 * 60, same),
        ],
        [],
      ),
    ).toEqual([
      [undefined, [[30, 20], [10]]],
      [undefined, [[-24 * 60]]],
    ]);
  });
});
