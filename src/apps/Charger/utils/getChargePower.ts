import { type Charge } from '../interfaces';

/** What the charger can give. */
export const MAX_POWER_W = 7400;

/** The readings of power, the first one first. */
export function getChargePower({
  readings,
}: Charge): { power: number; time: number }[] {
  return readings.flatMap(({ power, time }) =>
    power === undefined ? [] : [{ power, time }],
  );
}
