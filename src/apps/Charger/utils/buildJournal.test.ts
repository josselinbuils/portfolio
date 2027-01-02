import { describe, expect, it } from 'vitest';

import { type LogRecord } from '../interfaces';
import { buildJournal } from './buildJournal';
import { getChargeEnergy } from './getChargeEnergy';

const fromCharger = (time: number, ...message: unknown[]): LogRecord => ({
  from: 'charger',
  message,
  time,
});
const fromServer = (time: number, ...message: unknown[]): LogRecord => ({
  from: 'server',
  message,
  time,
});
const state = (time: number, status: string, errorCode = 'NoError') =>
  fromCharger(time, 2, `state-${time}`, 'StatusNotification', {
    connectorId: 1,
    errorCode,
    status,
  });
const start = (time: number, id: string, transactionId: number) => [
  fromCharger(time, 2, id, 'StartTransaction', {
    connectorId: 1,
    meterStart: 1000,
  }),
  fromServer(time + 1, 3, id, {
    idTagInfo: { status: 'Accepted' },
    transactionId,
  }),
];

describe('buildJournal', () => {
  it('puts the answers with their messages', () => {
    const { entries } = buildJournal([
      fromCharger(1, 2, '100', 'StatusNotification', { status: 'Available' }),
      // The same id, but the other way
      fromServer(2, 2, '100', 'ChangeConfiguration', { key: 'a', value: '0' }),
      fromServer(3, 3, '100', {}),
      fromCharger(4, 3, '100', { status: 'Rejected' }),
    ]);

    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({
      detail: 'a = 0, Rejected',
      from: 'server',
      level: 'warning',
    });
    expect(entries[0].records.map(({ time }) => time)).toEqual([2, 4]);
    expect(entries[1].records.map(({ time }) => time)).toEqual([1, 3]);
  });

  it('uses the last message when the charger starts its ids again', () => {
    const { entries } = buildJournal([
      fromCharger(1, 2, '100', 'BootNotification', {}),
      fromCharger(2, 2, '100', 'BootNotification', {}),
      fromServer(3, 3, '100', { status: 'Accepted' }),
    ]);

    expect(entries.map(({ records }) => records.length)).toEqual([2, 1]);
  });

  it('shows the refusals and the messages it does not know', () => {
    const { entries } = buildJournal([
      fromServer(1, 2, 'a', 'Unheard', { b: 1 }),
      fromCharger(2, 4, 'a', 'NotSupported', 'No idea', {}),
    ]);

    expect(entries[0]).toMatchObject({
      detail: 'Refused: NotSupported, No idea',
      level: 'warning',
      title: 'Unheard',
    });
  });

  it('follows a charge until it stops', () => {
    const { charges, state: lastState } = buildJournal([
      state(10, 'Preparing'),
      ...start(20, '1', 7),
      state(30, 'Charging'),
      fromCharger(40, 2, '2', 'MeterValues', {
        connectorId: 1,
        meterValue: [
          {
            sampledValue: [
              { value: '1500' },
              { measurand: 'Voltage', unit: 'V', value: '229.5' },
              {
                measurand: 'Power.Active.Import',
                unit: 'kW',
                value: '7.2',
              },
            ],
          },
        ],
      }),
      fromCharger(50, 2, '3', 'StopTransaction', {
        meterStop: 2500,
        reason: 'EVDisconnected',
        transactionId: 7,
      }),
      state(60, 'Available'),
      state(120_000, 'Faulted'),
    ]);

    expect(charges).toHaveLength(1);
    expect(charges[0]).toMatchObject({
      end: 50,
      readings: [{ energy: 1500, power: 7200, time: 40, voltage: 229.5 }],
      reason: 'EVDisconnected',
      start: 20,
      status: 'stopped',
      transactionId: 7,
    });
    expect(charges[0].states.map(({ name }) => name)).toEqual([
      'Preparing',
      'Charging',
      'Available',
    ]);
    expect(getChargeEnergy(charges[0])).toBe(1500);
    expect(lastState).toMatchObject({ name: 'Faulted', time: 120_000 });
  });

  it('keeps the time of a state that is repeated', () => {
    const { charges, state: lastState } = buildJournal([
      ...start(10, '1', 1),
      state(20, 'SuspendedEV'),
      state(30, 'SuspendedEV'),
      state(40, 'SuspendedEV', 'UnderVoltage'),
      state(50, 'SuspendedEV', 'UnderVoltage'),
    ]);

    expect(charges[0].states.map(({ time }) => time)).toEqual([20, 40]);
    expect(lastState).toMatchObject({ error: 'UnderVoltage', time: 40 });
  });

  it('tells a charge in progress from one that never ended', () => {
    const { charges } = buildJournal([
      ...start(10, '1', 1),
      ...start(20, '2', 2),
      state(30, 'Charging'),
    ]);

    expect(charges.map(({ end, status }) => [end, status])).toEqual([
      [undefined, 'running'],
      [20, 'lost'],
    ]);
    expect(
      buildJournal([...start(10, '1', 1), state(30, 'Available')]).charges[0],
    ).toMatchObject({ end: 30, status: 'lost' });
  });

  it('reports the errors of the charger', () => {
    const { entries, state: lastState } = buildJournal([
      state(10, 'Faulted', 'GroundFailure'),
    ]);

    expect(entries[0]).toMatchObject({
      detail: 'Faulted, GroundFailure',
      level: 'critical',
    });
    expect(lastState?.error).toBe('GroundFailure');
  });

  it('puts the events of the relay in their place', () => {
    const { entries } = buildJournal([
      state(10, 'Available'),
      state(30, 'Preparing'),
      { from: 'relay', text: 'Link closed: charger side, code=1006', time: 20 },
      {
        from: 'relay',
        text: "Connection refused (unexpected path): '/<b>'",
        time: 25,
      },
      { from: 'relay', silenceMs: 600_000, time: 29 },
    ]);

    expect(entries.map(({ kind, title }) => [kind, title])).toEqual([
      ['state', 'Plugged in, not charging'],
      ['link', 'The charger was silent for 10 min'],
      ['visit', 'Visit refused'],
      ['link', 'Link closed'],
      ['state', 'Ready'],
    ]);
    expect(entries[3]).toMatchObject({
      detail: 'charger side, code=1006',
      level: 'warning',
    });
  });

  it('accepts messages that make no sense', () => {
    expect(() =>
      buildJournal([
        fromCharger(1),
        fromCharger(2, 2, 'a', 'MeterValues', { meterValue: [null, {}] }),
        fromCharger(3, 2, 'b', 'StatusNotification', 'x'),
        fromServer(4, 3, 'c'),
      ]),
    ).not.toThrow();
  });
});
