import { type Drivetrain } from './drivetrains';

export type MotorState = {
  /** The gas, as a foot or a hand gives it. */
  gas: number;
  /** From 0. */
  gear: number;
  /** The most gas asked lately, which decides of the gear. */
  hurry: number;
  /** Whether the ignition is off for a moment. */
  isCut: boolean;
  isShiftingUp: boolean;
  /** From 0 to 1, or negative when an electric motor slows the vehicle down. */
  load: number;
  /** In seconds, since the last change of gear. */
  shiftAge: number;
  /** In turns per minute. */
  speed: number;
};

/** What a vehicle does, as it is known by the race. */
export type Ride = {
  /** From 0 to 1, what the driver asks. */
  gas: number;
  /** Whether it waits for the start, out of gear. */
  isWaiting: boolean;
  /** In m/s. */
  pace: number;
};

/** What changes up at least, in gas. */
const MIN_UP_GAS = 0.25;
/** In seconds, for a driver who lifts his foot to calm down. */
const CALMING_TIME = 4;
/** Of the highest speed: someone in a hurry uses it all. */
const DOWN = { calm: 0.48, hurried: 0.65 };
const UP = { calm: 0.6, hurried: 0.97 };
/** In seconds, before going back to the previous gear. */
const MIN_STAY = 1.5;
/** In seconds. */
const FOLLOW_TIME = { gas: 0.08, load: 0.03, speed: 0.04 };
/** During a change of gear: to give the motor its speed, then to let it fall. */
const SHIFT_LOADS = { down: 0.45, up: 0.35 };
/** What an electric motor gives back, and the pace from which it does, in m/s. */
const BRAKING = { load: 0.35, pace: 3 };

export function createMotorState({ idle }: Drivetrain): MotorState {
  return {
    gas: 0,
    gear: 0,
    hurry: 0,
    isCut: false,
    isShiftingUp: false,
    load: 0,
    shiftAge: Infinity,
    speed: idle,
  };
}

/** What a motor does after a time in seconds. */
export function driveMotor(
  state: MotorState,
  drivetrain: Drivetrain,
  ride: Ride,
  time: number,
): MotorState {
  // What is not a number would stay in the state for ever
  const wantedGas = clamp(ride.gas || 0, 0, 1);
  const gas = follow(state.gas, wantedGas, FOLLOW_TIME.gas, time);
  const pace = Math.abs(ride.pace) || 0;

  if (drivetrain.idle === 0) {
    return turnWheels(state, drivetrain, gas, pace);
  }
  return ride.isWaiting
    ? rev(state, drivetrain, gas, time)
    : shift(state, drivetrain, gas, pace, time);
}

/** 1 to change up, -1 to change down. */
function chooseWay(
  { gas, gear, hurry, isShiftingUp, shiftAge }: MotorState,
  { max, ratios, shiftTimes }: Drivetrain,
  pace: number,
): number {
  const getSpeed = (index: number) => pace * ratios[index];
  const isFree = (isSameWay: boolean) =>
    shiftAge >
    (isSameWay ? Math.max(shiftTimes.down, shiftTimes.up) : MIN_STAY);

  if (
    gear < ratios.length - 1 &&
    gas > MIN_UP_GAS &&
    getSpeed(gear) > max * mix(UP, hurry) &&
    isFree(isShiftingUp)
  ) {
    return 1;
  }
  return gear > 0 &&
    getSpeed(gear - 1) < max * mix(DOWN, hurry) &&
    isFree(!isShiftingUp)
    ? -1
    : 0;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, max));
}

function follow(
  value: number,
  wantedValue: number,
  followTime: number,
  time: number,
): number {
  return value + (wantedValue - value) * (1 - Math.exp(-time / followTime));
}

function mix(
  { calm, hurried }: { calm: number; hurried: number },
  gas: number,
): number {
  return calm + (hurried - calm) * gas;
}

/** Out of gear, with the throttle only. */
function rev(
  state: MotorState,
  { idle, max, revving }: Drivetrain,
  gas: number,
  time: number,
): MotorState {
  const wantedSpeed = idle + gas * (max - idle);
  const gap = wantedSpeed - state.speed;
  const speed =
    state.speed + clamp(gap, -revving.down * time, revving.up * time);
  const isRising = gap > revving.up * time;
  const isFalling = gap < -revving.down * time;
  const wantedLoad = isRising ? 0.4 + 0.6 * gas : isFalling ? 0 : 0.25 * gas;

  return {
    ...state,
    gas,
    gear: 0,
    isCut: false,
    load: follow(state.load, wantedLoad, FOLLOW_TIME.load, time),
    shiftAge: Infinity,
    speed,
  };
}

function shift(
  state: MotorState,
  drivetrain: Drivetrain,
  gas: number,
  pace: number,
  time: number,
): MotorState {
  const { hasQuickShift = false, idle, launch, shiftTimes } = drivetrain;
  const hurry = Math.max(gas, follow(state.hurry, gas, CALMING_TIME, time));
  const way = chooseWay({ ...state, gas, hurry }, drivetrain, pace);
  const gear = state.gear + way;
  const isShiftingUp = way === 0 ? state.isShiftingUp : way > 0;
  const shiftAge = way === 0 ? state.shiftAge + time : 0;
  const timeLeft = (isShiftingUp ? shiftTimes.up : shiftTimes.down) - shiftAge;
  const isShifting = timeLeft > 0;
  const isCut = isShifting && isShiftingUp && hasQuickShift;
  const wantedSpeed = Math.max(
    pace * drivetrain.ratios[gear],
    gear === 0 ? idle + gas * (launch - idle) : idle,
  );
  let wantedLoad = gas;

  if (isShifting && !isShiftingUp) {
    wantedLoad = Math.max(gas, SHIFT_LOADS.down);
  } else if (isShifting && !isCut) {
    wantedLoad = SHIFT_LOADS.up;
  }
  return {
    gas,
    gear,
    hurry,
    isCut,
    isShiftingUp,
    load: follow(state.load, wantedLoad, FOLLOW_TIME.load, time),
    shiftAge,
    speed: isShifting
      ? state.speed +
        (wantedSpeed - state.speed) * Math.min(time / (timeLeft + time), 1)
      : follow(state.speed, wantedSpeed, FOLLOW_TIME.speed, time),
  };
}

/** Without any gear nor clutch. */
function turnWheels(
  state: MotorState,
  { ratios }: Drivetrain,
  gas: number,
  pace: number,
): MotorState {
  const braking = BRAKING.load * Math.min(pace / BRAKING.pace, 1) * (1 - gas);

  return {
    ...state,
    gas,
    load: gas - braking,
    speed: pace * ratios[0],
  };
}
