import { describe, expect, it } from 'vitest';

import { type Entry } from '../interfaces';
import { filterEntries, MARGIN_MS } from './filterEntries';

const HOUR_MS = 60 * 60 * 1000;
const NOW = 100 * HOUR_MS;
const FILTERS = {
  onlyProblems: false,
  period: 'all',
  search: '',
  sender: 'all',
} as const;

const createEntry = (id: number, entry: Partial<Entry> = {}): Entry => ({
  detail: '',
  from: 'charger',
  id,
  kind: 'state',
  level: 'info',
  records: [],
  time: NOW,
  title: '',
  ...entry,
});

describe('filterEntries', () => {
  const entries = [
    createEntry(1, { level: 'warning', time: NOW - HOUR_MS, title: 'Paused' }),
    createEntry(2, { from: 'server', time: NOW - 30 * HOUR_MS }),
    createEntry(3, {
      records: [
        { from: 'charger', message: [2, 'a', 'b', { info: 'Wait' }], time: 0 },
      ],
      time: NOW - 2 * HOUR_MS,
    }),
  ];
  const filter = (filters: Partial<Parameters<typeof filterEntries>[1]>) =>
    filterEntries(entries, { ...FILTERS, ...filters }, undefined, NOW).map(
      ({ id }) => id,
    );

  it('applies each filter', () => {
    expect(filter({})).toEqual([1, 2, 3]);
    expect(filter({ onlyProblems: true })).toEqual([1]);
    expect(filter({ period: '24-hours' })).toEqual([1, 3]);
    expect(filter({ sender: 'server' })).toEqual([2]);
  });

  it('searches all the words, in the messages too', () => {
    expect(filter({ search: 'paused' })).toEqual([1]);
    expect(filter({ search: 'WAIT info' })).toEqual([3]);
    expect(filter({ search: 'wait paused' })).toEqual([]);
  });

  it('only keeps what is around a charge, whatever the period', () => {
    const start = NOW - 30 * HOUR_MS + MARGIN_MS;
    const charge = {
      end: start + 1,
      id: 1,
      readings: [],
      start,
      states: [],
      status: 'stopped',
    } as const;

    expect(
      filterEntries(
        entries,
        { ...FILTERS, period: '24-hours' },
        { ...charge, readings: [], states: [] },
        NOW,
      ).map(({ id }) => id),
    ).toEqual([2]);
  });
});
