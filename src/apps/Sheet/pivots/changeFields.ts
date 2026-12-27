import {
  type PivotCalculation,
  type PivotDefinition,
  type PivotField,
  type PivotValue,
} from '../types/PivotTable';
import { isAddedGroup } from './dateGroups';
import { type OpenedSource, type SourceColumn } from './openSource';

export type FieldPlace = { index: number; zone: PivotZone };

export type GroupZone = Exclude<PivotZone, 'values'>;

export type PivotZone = 'columns' | 'filters' | 'rows' | 'values';

export const GROUP_ZONES: readonly GroupZone[] = ['columns', 'filters', 'rows'];

/** Adds a column of the source. It can only make groups once, unlike the values. */
export function addField(
  definition: PivotDefinition,
  { index, zone }: FieldPlace,
  { readColumn }: OpenedSource,
  field: PivotField,
): PivotDefinition {
  if (zone === 'values') {
    const column = readColumn(field.name);

    return column
      ? {
          ...definition,
          values: definition.values.toSpliced(
            index,
            0,
            createValue(column.group?.dates ?? column),
          ),
        }
      : definition;
  }
  const isOther = ({ name }: PivotField): boolean => name !== field.name;
  const others = {
    ...definition,
    ...Object.fromEntries(
      GROUP_ZONES.map((name) => [name, definition[name].filter(isOther)]),
    ),
  };
  const removedCount = definition[zone]
    .slice(0, index)
    .filter((item) => !isOther(item)).length;

  return {
    ...others,
    [zone]: others[zone].toSpliced(index - removedCount, 0, field),
  };
}

/** The columns that a new pivot table starts with: a text to group by, and a number to add up. */
export function getFirstFields({
  names,
  readColumn,
  recordCount,
}: OpenedSource): Pick<PivotDefinition, 'rows' | 'values'> {
  const columns = names.flatMap((name) => readColumn(name) ?? []);
  const hasTexts = ({ items }: SourceColumn): boolean =>
    items.values().some((value) => typeof value === 'string');
  /** The column of the names or of the numbers of the records makes no useful group nor sum. */
  const isRepeated = ({ items }: SourceColumn): boolean =>
    items.size < recordCount;
  const isIdentifier = (column: SourceColumn): boolean =>
    !isRepeated(column) &&
    column.items.values().every((value) => Number.isInteger(value));
  const row =
    columns.find((column) => hasTexts(column) && isRepeated(column)) ??
    columns.find(hasTexts);
  const numbers = columns.filter(isNumeric);
  const value =
    numbers.find((column) => !isIdentifier(column)) ?? numbers.at(0);

  return {
    rows: row ? [{ name: row.name }] : [],
    values: value ? [createValue(value)] : [],
  };
}

export function moveField(
  definition: PivotDefinition,
  from: FieldPlace,
  to: FieldPlace,
  source: OpenedSource,
): PivotDefinition {
  const isSameZone = from.zone === to.zone;
  const index = to.index - (isSameZone && from.index < to.index ? 1 : 0);
  const field = definition[from.zone][from.index];
  const others = {
    ...removeField(definition, from),
    ...(to.zone !== 'values' && { dateGroups: definition.dateGroups }),
  };

  if (from.zone === 'values' && isSameZone) {
    return {
      ...others,
      values: others.values.toSpliced(index, 0, definition.values[from.index]),
    };
  }
  return addField(
    others,
    { index, zone: to.zone },
    source,
    from.zone === 'values' ? { name: field.name } : field,
  );
}

/** The groups of dates only exist while they are in the table. */
export function removeField(
  definition: PivotDefinition,
  { index, zone }: FieldPlace,
): PivotDefinition {
  const { name } = definition[zone][index];

  return {
    ...definition,
    dateGroups: definition.dateGroups.filter(
      (group) => group.name !== name || !isAddedGroup(group),
    ),
    [zone]: definition[zone].toSpliced(index, 1),
  };
}

export function replaceField(
  definition: PivotDefinition,
  { index, zone }: FieldPlace,
  field: PivotField | PivotValue,
): PivotDefinition {
  return {
    ...definition,
    [zone]: definition[zone].map((item, itemIndex) =>
      itemIndex === index ? field : item,
    ),
  };
}

/** Its name follows the calculation, even if it had its own one. */
export function setCalculation(
  definition: PivotDefinition,
  index: number,
  calculation: PivotCalculation,
  { readColumn }: OpenedSource,
): PivotDefinition {
  const value = definition.values[index];
  const column = readColumn(value.name);
  const hasOwnFormat = value.calculation !== 'count' && calculation !== 'count';

  return column
    ? {
        ...definition,
        values: definition.values.with(index, {
          ...createValue(column, calculation),
          ...(hasOwnFormat && { format: value.format }),
        }),
      }
    : definition;
}

/** A number is added up in its own format, and anything else is counted. */
function createValue(
  column: SourceColumn,
  calculation: PivotCalculation = isNumeric(column) ? 'sum' : 'count',
): PivotValue {
  return {
    calculation,
    format: calculation === 'count' ? 'General' : column.format,
    name: column.name,
  };
}

function isNumeric({ isDate, items }: SourceColumn): boolean {
  const values = [...items.values()].filter((value) => value !== undefined);

  return (
    !isDate &&
    values.length > 0 &&
    values.every((value) => typeof value === 'number')
  );
}
