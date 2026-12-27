import {
  type PivotCaptions,
  type PivotDefinition,
  type PivotField,
} from '../types/PivotTable';
import { makeUnique } from './helpers/uniqueNames';

export const CALCULATIONS = {
  average: 'Average',
  count: 'Count',
  max: 'Max',
  min: 'Min',
  sum: 'Sum',
} as const;

export const CAPTIONS: PivotCaptions = {
  all: '(All)',
  blank: '(blank)',
  columns: 'Column Labels',
  grandTotal: 'Grand Total',
  rows: 'Row Labels',
  several: '(Multiple Items)',
  total: 'Total',
  values: 'Values',
};

export function getFieldCaption({ caption, name }: PivotField): string {
  return caption ?? name;
}

/** Excel refuses the ones that are the same, or the name of a column. */
export function getValueCaptions({
  columnNames,
  values,
}: Pick<PivotDefinition, 'columnNames' | 'values'>): string[] {
  return makeUnique(
    values.map(
      ({ calculation, caption, name }) =>
        caption ??
        makeUnique([`${CALCULATIONS[calculation]} of ${name}`], columnNames)[0],
    ),
  );
}
