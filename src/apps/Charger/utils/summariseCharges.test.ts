import { describe, expect, it } from 'vitest';

import { type Charge } from '../interfaces';
import { getChargeEnd } from './getChargeEnd';
import {
  getChargeTitle,
  getEndTone,
  summariseCharges,
} from './summariseCharges';

const MINUTE_MS = 60 * 1000;
const START = new Date(2027, 0, 2, 12).getTime();

const makeCharge = (changes: Partial<Charge>) => {
  const charge: Charge = {
    end: START + 47 * MINUTE_MS,
    id: 1,
    readings: [],
    start: START,
    states: [],
    status: 'stopped',
    ...changes,
  };
  return { charge, end: getChargeEnd(charge) };
};
const cut = makeCharge({ reason: 'Other' });
const normal = makeCharge({ reason: 'Local' });
const running = makeCharge({ end: undefined, status: 'running' });

describe('summariseCharges', () => {
  it('leaves out the charge in progress', () => {
    expect(summariseCharges([])).toBe('No charge yet');
    expect(summariseCharges([running])).toBe('First charge');
    expect(summariseCharges([running, normal])).toBe(
      'The last charge did not cut out',
    );
    expect(summariseCharges([cut])).toBe('The last charge cut out');
    expect(summariseCharges([running, normal, normal])).toBe(
      'None of the last 2 charges cut out',
    );
    expect(summariseCharges([running, cut, normal, cut])).toBe(
      '2 of the last 3 charges cut out',
    );
  });
});

describe('getEndTone', () => {
  it('warns when the charge in progress is paused', () => {
    const paused = makeCharge({
      end: undefined,
      states: [{ name: 'SuspendedEV', time: START + MINUTE_MS }],
      status: 'running',
    });
    expect([cut, normal, running, paused].map(getEndTone)).toEqual([
      'bad',
      'muted',
      'good',
      'warning',
    ]);
  });
});

describe('getChargeTitle', () => {
  it('says how the charge ended', () => {
    const now = START + 60 * MINUTE_MS;
    expect(getChargeTitle(cut, now)).toBe(
      'Sat 2 Jan: cut\u00A0out after 47 min',
    );
    expect(getChargeTitle(running, now)).toBe(
      'Sat 2 Jan: charging, started 1 h 00 min ago',
    );
    expect(getChargeTitle(makeCharge({ status: 'lost' }), now)).toBe(
      'Sat 2 Jan: end never told',
    );
  });
});
