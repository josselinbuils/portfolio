import { type FieldPlace, type PivotZone } from '../../../pivots/changeFields';
import { type PivotDefinition } from '../../../types/PivotTable';

/** From the first one of the panel to the last one. */
export const ZONES: readonly PivotZone[] = [
  'rows',
  'columns',
  'values',
  'filters',
];

/** Where an arrow key moves a field: one place further, then in the next list. */
export function getNextPlace(
  definition: PivotDefinition,
  { index, zone }: FieldPlace,
  step: -1 | 1,
): FieldPlace | undefined {
  const newIndex = index + step;

  if (newIndex >= 0 && newIndex < definition[zone].length) {
    return { index: newIndex, zone };
  }
  const nextZone = ZONES.at(ZONES.indexOf(zone) + step);

  return nextZone === undefined || (step < 0 && zone === ZONES[0])
    ? undefined
    : { index: step > 0 ? 0 : definition[nextZone].length, zone: nextZone };
}
