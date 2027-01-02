import { type Charge, type ChargerState } from '../interfaces';
import { describeError, describeState, describeStop } from './descriptions';
import { formatMetric, toLowerFirst } from './format';
import {
  getLastReading,
  getVoltageProblem,
  MAX_VOLTAGE,
  MIN_VOLTAGE,
} from './voltage';

export type ChargeEnd = {
  /** Of a cut, only when the log tells it. */
  cause?: Cause;
  /** Whether the charge stopped without anyone asking for it. */
  isCut: boolean;
  label: string;
  meaning: string;
  /** When the power stopped, which can be long before the car is unplugged. */
  time?: number;
};

type Cause = { isVoltage: boolean; label: string; meaning: string };

/** The ones of a person. OCPP leaves out the reason when the charge is stopped at the charger. */
const ASKED_REASONS = new Set<string | undefined>([
  'EVDisconnected',
  'Local',
  'Remote',
  undefined,
  'UnlockCommand',
]);
const CHARGING_STATES = new Set(['Charging', 'SuspendedEV']);
/** A pause this long before the end is not a part of a stop that was asked. */
const PAUSE_MIN_MS = 60_000;
const STOPPED_STATES = new Set(['Faulted', 'SuspendedEVSE', 'Unavailable']);

export function getChargeEnd(charge: Charge): ChargeEnd {
  const { end, reason, start, states, status } = charge;
  const ownStates = states.filter(({ time }) => time >= start);
  const problems = ownStates
    .slice(ownStates.findLastIndex(({ name }) => CHARGING_STATES.has(name)) + 1)
    .filter(({ error, name }) => error ?? STOPPED_STATES.has(name));
  const problem = problems.at(0);
  const time =
    problem && end ? Math.min(problem.time, end) : (problem?.time ?? end);
  const error = problems.find((state) => state.error)?.error;

  const isPausedByCar =
    reason === 'Other' &&
    ownStates.findLast((state) => state.time <= (end ?? Infinity))?.name ===
      'SuspendedEV';
  const isCarFoundAgain =
    reason === 'EVDisconnected' && isPluggedAgain(ownStates, end);
  const isCut =
    error !== undefined ||
    problems.some(({ name }) => name === 'Faulted') ||
    (status !== 'running' &&
      problem !== undefined &&
      (!ASKED_REASONS.has(reason) ||
        (end ?? 0) - problem.time >= PAUSE_MIN_MS)) ||
    (status !== 'running' && !ASKED_REASONS.has(reason) && !isPausedByCar) ||
    isCarFoundAgain;

  if (isCut) {
    const cause = getCause(charge, time, error, isCarFoundAgain);
    return {
      cause,
      isCut,
      label: cause
        ? `Cut out: ${toLowerFirst(cause.label)}`
        : 'Cut out, cause unknown',
      meaning:
        cause?.meaning ??
        'The charger stopped by itself and gave no precise reason.',
      time,
    };
  }
  return {
    isCut,
    time: end,
    ...describeNormalEnd(charge, ownStates.at(-1), isPausedByCar),
  };
}

function describeNormalEnd(
  { reason, status }: Charge,
  state: ChargerState | undefined,
  isPausedByCar: boolean,
): Pick<ChargeEnd, 'label' | 'meaning'> {
  if (status === 'lost') {
    return {
      label: 'End never told',
      meaning:
        'The charger went on without saying that the charge was over, as it does when it restarts or loses the network.',
    };
  }
  if (status === 'running') {
    return state && state.name !== 'Charging' && state.name !== 'Preparing'
      ? describeState(state.name)
      : { label: 'Charging now', meaning: 'The car is taking power.' };
  }
  return isPausedByCar
    ? {
        label: 'Car stopped taking power',
        meaning:
          'The charger ended the charge after that. The car may be full.',
      }
    : describeStop(reason);
}

function getCause(
  charge: Charge,
  time: number | undefined,
  error: string | undefined,
  isCarFoundAgain: boolean,
): Cause | undefined {
  const { reason } = charge;

  if (error) {
    return {
      isVoltage: error === 'OverVoltage' || error === 'UnderVoltage',
      ...describeError(error),
    };
  }
  const voltage = getLastReading(charge, 'voltage', time)?.value;

  const voltageProblem =
    voltage === undefined ? undefined : getVoltageProblem(voltage);

  if (voltage !== undefined && voltageProblem) {
    return {
      isVoltage: true,
      label: `Voltage ${voltageProblem}`,
      meaning: `The grid was at ${formatMetric('voltage', voltage)}, and must stay between ${MIN_VOLTAGE} V and ${MAX_VOLTAGE} V.`,
    };
  }
  if (isCarFoundAgain) {
    return {
      isVoltage: false,
      label: 'Car lost for a moment',
      meaning:
        'The charger stopped detecting the car, then found it again at once. If nobody touched the cable, suspect the cable or the socket.',
    };
  }
  return ASKED_REASONS.has(reason) || reason === 'Other'
    ? undefined
    : { isVoltage: false, ...describeStop(reason) };
}

function isPluggedAgain(
  states: ChargerState[],
  end: number | undefined,
): boolean {
  const state = states.at(-1);
  return (
    end !== undefined &&
    state !== undefined &&
    state.time >= end &&
    (state.name === 'Charging' || state.name === 'Preparing')
  );
}
