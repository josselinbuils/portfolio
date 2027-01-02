import { describe, expect, it } from 'vitest';

import { type Charge } from '../interfaces';
import { getChargeEnd } from './getChargeEnd';

const MINUTE_MS = 60 * 1000;
const END = 60 * MINUTE_MS;

const makeCharge = (changes: Partial<Charge>): Charge => ({
  end: END,
  id: 1,
  readings: [],
  start: 0,
  states: [{ name: 'Charging', time: 1 }],
  status: 'stopped',
  ...changes,
});

describe('getChargeEnd', () => {
  it.each(['Local', 'Remote', 'EVDisconnected', undefined])(
    'knows that someone asked for it: %s',
    (reason) => {
      const end = getChargeEnd(makeCharge({ reason }));
      expect(end.isCut).toBe(false);
      expect(end.cause).toBeUndefined();
    },
  );

  it('finds the cause of a fault', () => {
    const end = getChargeEnd(
      makeCharge({
        reason: 'Other',
        states: [
          { name: 'Charging', time: 1 },
          { error: 'UnderVoltage', name: 'SuspendedEVSE', time: END - 20_000 },
          { name: 'Faulted', time: END + 1000 },
        ],
      }),
    );
    expect(end).toMatchObject({
      cause: { isVoltage: true },
      isCut: true,
      // The power stopped before the charge was over
      time: END - 20_000,
    });
  });

  it('does not make up a cause', () => {
    const end = getChargeEnd(makeCharge({ reason: 'Other' }));
    expect(end).toMatchObject({
      isCut: true,
      label: 'Cut out, cause unknown',
    });
    expect(end.cause).toBeUndefined();
  });

  it('uses the voltage only when it was read just before', () => {
    const getCause = (time: number) =>
      getChargeEnd(
        makeCharge({ readings: [{ time, voltage: 198 }], reason: 'Other' }),
      ).cause;

    expect(getCause(END - MINUTE_MS)).toMatchObject({ isVoltage: true });
    expect(getCause(END - 20 * MINUTE_MS)).toBeUndefined();
  });

  it('sees a charger that paused long before the car was unplugged', () => {
    const states = (time: number) => [
      { name: 'Charging', time: 1 },
      { name: 'SuspendedEVSE', time },
    ];

    expect(
      getChargeEnd(
        makeCharge({
          reason: 'EVDisconnected',
          states: states(END - 30 * MINUTE_MS),
        }),
      ),
    ).toMatchObject({ isCut: true, time: END - 30 * MINUTE_MS });
    expect(
      getChargeEnd(makeCharge({ reason: 'Local', states: states(END - 500) }))
        .isCut,
    ).toBe(false);
  });

  it('sees a car that is lost then found again', () => {
    const getEnd = (...names: string[]) =>
      getChargeEnd(
        makeCharge({
          reason: 'EVDisconnected',
          states: names.map((name, index) => ({ name, time: END + index })),
        }),
      );
    expect(getEnd('Available', 'Preparing')).toMatchObject({
      cause: { label: 'Car lost for a moment' },
      isCut: true,
    });
    expect(getEnd('Available').isCut).toBe(false);
  });

  it('does not blame the charger when the car is full', () => {
    expect(
      getChargeEnd(
        makeCharge({
          reason: 'Other',
          states: [
            { name: 'Charging', time: 1 },
            { name: 'SuspendedEV', time: END - 5 * MINUTE_MS },
          ],
        }),
      ),
    ).toMatchObject({ isCut: false, label: 'Car stopped taking power' });
  });

  it('only calls a charge in progress a cut when the charger reports an error', () => {
    const getEnd = (name: string, error?: string) =>
      getChargeEnd(
        makeCharge({
          end: undefined,
          states: [
            { name: 'Charging', time: 1 },
            { error, name, time: END },
          ],
          status: 'running',
        }),
      );
    expect(getEnd('SuspendedEVSE').isCut).toBe(false);
    expect(getEnd('SuspendedEV').isCut).toBe(false);
    expect(getEnd('Faulted')).toMatchObject({ isCut: true, time: END });
    expect(getEnd('SuspendedEVSE', 'HighTemperature').isCut).toBe(true);
  });
});
