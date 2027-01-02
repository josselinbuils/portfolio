import { describe, expect, it } from 'vitest';

import { createMotorState, driveMotor, type MotorState } from './driveMotor';
import {
  type Drivetrain,
  HONDA_E_DRIVETRAIN,
  MAZDA_MX5_DRIVETRAIN,
  TRIUMPH_STREET_TRIPLE_DRIVETRAIN,
  YAMAHA_XT500_DRIVETRAIN,
} from './drivetrains';

describe('driveMotor', () => {
  const TIME = 1 / 60;
  const GEARBOXES: [string, Drivetrain][] = [
    ['MX-5', MAZDA_MX5_DRIVETRAIN],
    ['Street Triple', TRIUMPH_STREET_TRIPLE_DRIVETRAIN],
    ['XT500', YAMAHA_XT500_DRIVETRAIN],
  ];

  function drive(
    drivetrain: Drivetrain,
    duration: number,
    getRide: (time: number) => { gas: number; pace: number },
  ): MotorState[] {
    const states = [createMotorState(drivetrain)];

    for (let time = 0; time < duration; time += TIME) {
      states.push(
        driveMotor(
          states.at(-1)!,
          drivetrain,
          { ...getRide(time), isWaiting: false },
          TIME,
        ),
      );
    }
    return states;
  }

  it.each(GEARBOXES)(
    'goes through all the gears of the %s',
    (_, drivetrain) => {
      const { idle, max, ratios } = drivetrain;
      const top = (0.95 * max) / ratios.at(-1)!;
      const states = drive(drivetrain, 40, (time) =>
        time < 20
          ? { gas: 1, pace: (top * time) / 20 }
          : { gas: 0, pace: top * Math.max(0, 2 - time / 20) },
      );
      const gears = states
        .map(({ gear }) => gear)
        .filter((gear, index, all) => gear !== all[index - 1]);
      const up = ratios.map((_ratio, index) => index);

      expect(gears).toEqual([...up, ...up.toReversed().slice(1)]);
      expect(Math.max(...states.map(({ speed }) => speed))).toBeLessThan(
        1.02 * max,
      );
      expect(Math.min(...states.map(({ speed }) => speed))).toBeGreaterThan(
        0.99 * idle,
      );
    },
  );

  it('keeps its gear when the foot is lifted for a moment', () => {
    const states = drive(TRIUMPH_STREET_TRIPLE_DRIVETRAIN, 12, (time) => ({
      gas: time % 3 < 2.4 ? 1 : 0.3,
      pace: Math.min(6 * time, 24),
    }));

    expect(new Set(states.slice(-360).map(({ gear }) => gear)).size).toBe(1);
  });

  it('does not hesitate between two gears', () => {
    const states = drive(MAZDA_MX5_DRIVETRAIN, 60, (time) => ({
      gas: 0.5 + 0.5 * Math.sin(5 * time),
      pace: 24 + 2 * Math.sin(time),
    }));
    const quickReturns = states.filter(({ gear, isShiftingUp }, index) => {
      const previous = states[Math.max(index - 1, 0)];

      return (
        gear !== previous.gear &&
        isShiftingUp !== previous.isShiftingUp &&
        previous.shiftAge < 1.5
      );
    });

    expect(quickReturns).toEqual([]);
  });

  it('lets the throttle go to change up, or cuts the ignition', () => {
    const accelerate = (time: number) => ({ gas: 1, pace: 4 * time });
    const isCalm = ({ load, shiftAge }: MotorState) =>
      load < 0.5 && shiftAge < 1;

    expect(drive(YAMAHA_XT500_DRIVETRAIN, 6, accelerate).some(isCalm)).toBe(
      true,
    );
    expect(
      drive(TRIUMPH_STREET_TRIPLE_DRIVETRAIN, 8, accelerate).filter(
        ({ isCut }) => isCut,
      ).length * TIME,
    ).toBeCloseTo(TRIUMPH_STREET_TRIPLE_DRIVETRAIN.shiftTimes.up, 1);
  });

  it('forgets what is not a number', () => {
    const states = drive(MAZDA_MX5_DRIVETRAIN, 3, (time) =>
      time < 1 ? { gas: NaN, pace: NaN } : { gas: 0.5, pace: 20 },
    );

    expect(states.at(-1)!.load).toBeCloseTo(0.5, 1);
    expect(states.at(-1)!.speed).toBeGreaterThan(2000);
  });

  it('revs while it waits for the start', () => {
    let state = createMotorState(MAZDA_MX5_DRIVETRAIN);

    for (let time = 0; time < 2; time += TIME) {
      state = driveMotor(
        state,
        MAZDA_MX5_DRIVETRAIN,
        { gas: 1, isWaiting: true, pace: 0 },
        TIME,
      );
    }
    expect(state.speed).toBeGreaterThan(0.9 * MAZDA_MX5_DRIVETRAIN.max);
    expect(state.gear).toBe(0);
  });

  it('gives back what an electric motor does not use', () => {
    const states = drive(HONDA_E_DRIVETRAIN, 2, () => ({ gas: 0, pace: 20 }));

    expect(states.at(-1)).toMatchObject({ load: -0.35, speed: 5900 });
  });
});
