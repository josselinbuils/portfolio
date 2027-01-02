import { type Charge } from '../interfaces';

/** In Wh, from the readings while the charge is not over. */
export function getChargeEnergy({
  meterStart,
  meterStop,
  readings,
}: Charge): number | undefined {
  const last =
    meterStop ??
    readings.findLast(({ energy }) => energy !== undefined)?.energy;

  return last === undefined || meterStart === undefined
    ? undefined
    : last - meterStart;
}
