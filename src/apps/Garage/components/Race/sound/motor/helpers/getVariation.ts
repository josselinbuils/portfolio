import { type EngineFigures } from '../engines';
import { type Moment } from './Moment';

/** The fuller the cylinders, the more regular the combustion. */
export function getVariation(
  { full, idle, slowing }: EngineFigures['variation'],
  { isSlowing }: Moment,
  charge: number,
): number {
  return isSlowing
    ? slowing
    : full + (idle - full) * Math.max(1 - 1.4 * charge, 0);
}
