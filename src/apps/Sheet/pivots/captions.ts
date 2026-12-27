import {
  type PivotCaptions,
  type PivotDefinition,
  type PivotField,
  type PivotValue,
  type TypedCaption,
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

/** Where the file keeps the ones that are typed. */
export const CAPTION_ATTRIBUTES: Record<TypedCaption, string> = {
  columns: 'colHeaderCaption',
  grandTotal: 'grandTotalCaption',
  rows: 'rowHeaderCaption',
};

export function getFieldCaption({
  caption,
  name,
}: Pick<PivotField, 'caption' | 'name'>): string {
  return caption ?? name;
}

/** Excel refuses the ones that are the same, or the name of another field. */
export function getTakenNames({
  columnNames,
  columns,
  dateGroups,
  filters,
  rows,
}: Omit<PivotDefinition, 'values'>): string[] {
  return [
    ...columnNames,
    ...dateGroups.map(({ name }) => name),
    ...[...columns, ...filters, ...rows].flatMap(
      ({ caption }) => caption ?? [],
    ),
  ];
}

/** The one that a field has until another one is typed. */
export function getUsualCaption(field: PivotField | PivotValue): string {
  return 'calculation' in field
    ? `${CALCULATIONS[field.calculation]} of ${field.name}`
    : field.name;
}

export function getValueCaptions(definition: PivotDefinition): string[] {
  return makeUnique(
    definition.values.map((value) => value.caption ?? getUsualCaption(value)),
    getTakenNames(definition),
  );
}
