import { type Charge, type Tone } from '../interfaces';
import { formatDuration, formatShortDay, toLowerFirst } from './format';
import { type ChargeEnd } from './getChargeEnd';

export type EndedCharge = { charge: Charge; end: ChargeEnd };

/** Until the power stopped, which can be before the end of the transaction. */
export function getChargeDuration(
  { charge, end }: EndedCharge,
  now: number,
): number {
  return Math.max((end.time ?? now) - charge.start, 0);
}

export function getChargeTitle(endedCharge: EndedCharge, now: number): string {
  const { charge, end } = endedCharge;
  const duration = formatDuration(getChargeDuration(endedCharge, now));

  return `${formatShortDay(charge.start)}: ${
    end.isCut
      ? `cut\u00A0out after ${duration}`
      : charge.status === 'running'
        ? `${end.label === 'Charging now' ? 'charging' : toLowerFirst(end.label)}, started ${duration} ago`
        : charge.status === 'lost'
          ? toLowerFirst(end.label)
          : `${charge.reason === undefined ? 'stopped' : toLowerFirst(end.label)} after ${duration}`
  }`;
}

export function getEndTone({ charge, end }: EndedCharge): Tone {
  if (end.isCut) {
    return 'bad';
  }
  if (charge.status !== 'running') {
    return 'muted';
  }
  return charge.states.at(-1)?.name.startsWith('Suspended')
    ? 'warning'
    : 'good';
}

/** Leaves out the one in progress, which can still cut out. */
export function summariseCharges(charges: EndedCharge[]): string {
  const { length: cutCount } = charges.filter(({ end }) => end.isCut);
  const { length: count } = charges.filter(
    ({ charge, end }) => end.isCut || charge.status !== 'running',
  );

  if (count === 0) {
    return charges.length > 0 ? 'First charge' : 'No charge yet';
  }
  if (count === 1) {
    return cutCount === 1
      ? 'The last charge cut out'
      : 'The last charge did not cut out';
  }
  return `${cutCount || 'None'} of the last ${count} charges cut out`;
}
