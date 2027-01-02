import { type ChargerState, type Journal, type Tone } from '../interfaces';
import { describeError, describeState } from './descriptions';
import { formatDuration, formatMetric, formatMoment } from './format';
import { getChargeEnd } from './getChargeEnd';
import { getLastReading, getVoltageProblem } from './voltage';

export type CarMode =
  'charging' | 'cut' | 'offline' | 'paused' | 'plugged' | 'ready';

export type Lamp = {
  icon: 'car' | 'charger' | 'link' | 'voltage';
  label: string;
  /** Without it, there is nothing to look at. */
  tone?: Tone;
  value: string;
};

export type Now = {
  isPlugged: boolean;
  isSilent: boolean;
  lamps: Lamp[];
  mode: CarMode;
  text: string;
  title: string;
  tone: Tone;
};

/** The charger sends a heartbeat every minute. */
export const SILENCE_MIN_MS = 3 * 60 * 1000;
const PLUGGED_STATES = new Set([
  'Charging',
  'Finishing',
  'Preparing',
  'SuspendedEV',
  'SuspendedEVSE',
]);

/** Sums up what the charger and the car are doing. */
export function describeNow(
  { charges, states }: Pick<Journal, 'charges' | 'states'>,
  lastMessageTime: number | undefined,
  now: number,
): Now {
  const charge = charges.at(0);
  const state = states.at(-1);
  const isPlugged = isCarPlugged(states);
  const isSilent =
    lastMessageTime === undefined || now - lastMessageTime > SILENCE_MIN_MS;
  const end = charge && getChargeEnd(charge);
  /** Until the car is unplugged, whatever the charger says then. */
  const cut =
    end?.isCut &&
    state?.name !== 'Available' &&
    !states.some(
      ({ name, time }) =>
        name === 'Available' &&
        time > (charge?.states.at(-1)?.time ?? charge?.end ?? 0),
    )
      ? end
      : undefined;

  const voltage =
    charge &&
    getLastReading(
      charge,
      'voltage',
      cut ? cut.time : charge.status === 'running' ? now : 0,
    )?.value;
  const voltageProblem =
    voltage === undefined ? undefined : getVoltageProblem(voltage);
  const voltageLamp: Lamp[] =
    voltage === undefined
      ? []
      : [
          {
            icon: 'voltage',
            label: cut ? 'Voltage at the cut' : 'Voltage',
            tone: voltageProblem && 'bad',
            value: [formatMetric('voltage', voltage), voltageProblem]
              .filter(Boolean)
              .join(', '),
          },
        ];

  if (isSilent) {
    return {
      isPlugged,
      isSilent,
      lamps: [
        { icon: 'car', label: 'Car', value: 'Unknown' },
        { icon: 'charger', label: 'Charger', value: 'Unknown' },
        {
          icon: 'link',
          label: 'Connection',
          tone: 'warning',
          value:
            lastMessageTime === undefined
              ? 'None yet'
              : `Lost at ${formatMoment(lastMessageTime, now)}`,
        },
      ],
      mode: 'offline',
      text:
        lastMessageTime === undefined
          ? 'The charger has not said anything yet.'
          : `The charger has said nothing for ${formatDuration(now - lastMessageTime)}. ${describeLastState(state, isPlugged)}`,
      title: 'No news',
      tone: 'muted',
    };
  }
  const isFaulty = state?.error !== undefined || state?.name === 'Faulted';
  /** The charger can report an error and go on. */
  const isStopped = isFaulty && state.name !== 'Charging';
  const lamps: Lamp[] = [
    ...voltageLamp,
    { icon: 'car', label: 'Car', ...describeCar(state, isPlugged) },
    {
      icon: 'charger',
      label: 'Charger',
      tone: isFaulty ? 'bad' : undefined,
      value: isFaulty
        ? state.error
          ? describeError(state.error).label
          : 'Fault'
        : 'No fault',
    },
    { icon: 'link', label: 'Connection', value: 'Good' },
  ];

  if (cut) {
    return {
      isPlugged,
      isSilent,
      lamps,
      mode: 'cut',
      text: `The charger stopped by itself at ${formatMoment(cut.time ?? now, now)}. It does not start again by itself.`,
      title: 'Cut out',
      tone: 'bad',
    };
  }
  return {
    isPlugged,
    isSilent,
    lamps,
    ...describeCurrentState(state, isStopped, now),
  };
}

function describeCar(
  state: ChargerState | undefined,
  isPlugged: boolean,
): Pick<Lamp, 'tone' | 'value'> {
  switch (state?.name) {
    case 'Charging':
      return { value: 'Taking power' };
    case 'SuspendedEV':
      return { tone: 'warning', value: 'Takes no power' };
    case undefined:
      return { value: 'Unknown' };
    default:
      return { value: isPlugged ? 'Plugged in' : 'Not plugged in' };
  }
}

function describeCurrentState(
  state: ChargerState | undefined,
  isStopped: boolean,
  now: number,
): Pick<Now, 'mode' | 'text' | 'title' | 'tone'> {
  if (!state) {
    return {
      mode: 'offline',
      text: 'The charger has not told its state yet.',
      title: 'Unknown state',
      tone: 'muted',
    };
  }
  const since = formatMoment(state.time, now);
  const { label, meaning } = describeState(state.name);

  if (isStopped) {
    const error = state.error && describeError(state.error);
    return {
      mode: 'cut',
      text: error
        ? `${error.label}, since ${since}. ${error.meaning}`
        : `The charger reports a fault since ${since} and cannot charge.`,
      title: 'Fault',
      tone: 'bad',
    };
  }
  switch (state.name) {
    case 'Available':
      return {
        mode: 'ready',
        text: 'No car is plugged in.',
        title: label,
        tone: 'info',
      };
    case 'Charging':
      return {
        mode: 'charging',
        text: `The car has been taking power since ${since}.`,
        title: label,
        tone: 'good',
      };
    case 'Finishing':
      return {
        mode: 'plugged',
        text: `The car is still plugged in, since the end at ${since}.`,
        title: label,
        tone: 'info',
      };
    case 'Preparing':
      return {
        mode: 'plugged',
        text: `No charge has started since ${since}.`,
        title: label,
        tone: 'info',
      };
    case 'SuspendedEV':
      return {
        mode: 'paused',
        text: `${meaning} It may be full. Since ${since}.`,
        title: label,
        tone: 'warning',
      };
    default:
      return {
        mode: 'paused',
        text: [meaning, `Since ${since}.`].filter(Boolean).join(' '),
        title: label,
        tone: 'warning',
      };
  }
}

function describeLastState(
  state: ChargerState | undefined,
  isPlugged: boolean,
): string {
  if (!state) {
    return '';
  }
  return state.name === 'Charging'
    ? 'The car was charging, and may still be.'
    : isPlugged
      ? 'The car was plugged in, so it may be charging.'
      : 'No car was plugged in.';
}

/** Some states, such as a fault, do not tell it. */
function isCarPlugged(states: ChargerState[]): boolean {
  const name = states.findLast(
    (state) => state.name === 'Available' || PLUGGED_STATES.has(state.name),
  )?.name;
  return name !== undefined && name !== 'Available';
}
