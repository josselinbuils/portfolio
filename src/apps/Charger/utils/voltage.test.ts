import { describe, expect, it } from 'vitest';

import { type Charge } from '../interfaces';
import { describeVoltage, getVoltageProblem } from './voltage';

const MINUTE_MS = 60 * 1000;

const describeReadings = (...voltages: number[]) => {
  const charge: Charge = {
    id: 1,
    readings: voltages.map((voltage, index) => ({
      time: index * MINUTE_MS,
      voltage,
    })),
    start: 0,
    states: [],
    status: 'stopped',
  };
  return describeVoltage(charge, voltages.length * MINUTE_MS);
};

describe('getVoltageProblem', () => {
  it('agrees with the value that shows', () => {
    expect([206.4, 206.6, 230, 253.4, 253.6].map(getVoltageProblem)).toEqual([
      'too low',
      undefined,
      undefined,
      undefined,
      'too high',
    ]);
  });
});

describe('describeVoltage', () => {
  it('tells what the voltage did', () => {
    expect(describeReadings()).toBeUndefined();
    expect(describeReadings(231, 230, 229)).toBe(
      'The voltage was normal just before, at 229 V.',
    );
    expect(describeReadings(231, 231, 231, 231, 231, 222, 214, 206)).toBe(
      'The voltage fell from 231 V to 206 V in 3 min.',
    );
    expect(describeReadings(205, 205, 205)).toBe(
      'The voltage was at 205 V just before.',
    );
  });
});
