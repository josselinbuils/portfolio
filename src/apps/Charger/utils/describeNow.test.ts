import { describe, expect, it } from 'vitest';

import { type Charge, type ChargerState } from '../interfaces';
import { describeNow } from './describeNow';

const MINUTE_MS = 60 * 1000;
const NOW = new Date(2027, 0, 2, 12).getTime();

const makeState = (
  name: string,
  minutesAgo: number,
  error?: string,
): ChargerState => ({ error, name, time: NOW - minutesAgo * MINUTE_MS });
const describeStates = (states: ChargerState[], charges: Charge[] = []) =>
  describeNow({ charges, states }, NOW, NOW);

const cutCharge: Charge = {
  end: NOW - 10 * MINUTE_MS,
  id: 1,
  readings: [{ time: NOW - 11 * MINUTE_MS, voltage: 205 }],
  reason: 'Other',
  start: NOW - 60 * MINUTE_MS,
  states: [makeState('Charging', 60), makeState('Faulted', 10)],
  status: 'stopped',
};

describe('describeNow', () => {
  it.each([
    ['Available', 'ready', false],
    ['Preparing', 'plugged', true],
    ['Charging', 'charging', true],
    ['SuspendedEV', 'paused', true],
    ['SuspendedEVSE', 'paused', true],
    ['Finishing', 'plugged', true],
    ['Faulted', 'cut', false],
  ])('describes %s', (name, mode, isPlugged) => {
    expect(describeStates([makeState(name, 5)])).toMatchObject({
      isPlugged,
      isSilent: false,
      mode,
    });
  });

  it('accepts a log without any state', () => {
    expect(describeStates([])).toMatchObject({
      isPlugged: false,
      mode: 'offline',
      title: 'Unknown state',
    });
    expect(
      describeNow({ charges: [], states: [] }, undefined, NOW),
    ).toMatchObject({ isSilent: true, title: 'No news' });
  });

  it('claims nothing when the charger is silent', () => {
    const { lamps, mode, text } = describeNow(
      { charges: [], states: [makeState('Charging', 60)] },
      NOW - 20 * MINUTE_MS,
      NOW,
    );
    expect(mode).toBe('offline');
    expect(text).toContain('20 min');
    expect(lamps.map(({ value }) => value)).toEqual([
      'Unknown',
      'Unknown',
      'Lost at 11:40',
    ]);
  });

  it('shows a cut until the car is unplugged', () => {
    const states = [makeState('Charging', 60), makeState('Faulted', 10)];

    for (const more of [[], [makeState('Finishing', 5)]]) {
      const { lamps, mode } = describeStates([...states, ...more], [cutCharge]);
      expect(mode).toBe('cut');
      expect(lamps[0]).toMatchObject({ tone: 'bad', value: '205 V, too low' });
    }
    expect(
      describeStates([...states, makeState('Available', 5)], [cutCharge]).mode,
    ).toBe('ready');
    expect(
      describeStates(
        [...states, makeState('Available', 5), makeState('Preparing', 1)],
        [cutCharge],
      ).mode,
    ).toBe('plugged');
  });

  it('sees that the car is unplugged just after a cut', () => {
    const available = makeState('Available', 9.5);
    expect(
      describeStates(
        [...cutCharge.states, available],
        [{ ...cutCharge, states: [...cutCharge.states, available] }],
      ).mode,
    ).toBe('ready');
  });
});
