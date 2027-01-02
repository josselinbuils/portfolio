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

  // The meter never goes back, unless the charger set it to zero meanwhile
  return last === undefined || meterStart === undefined || last < meterStart
    ? undefined
    : last - meterStart;
}
