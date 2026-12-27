import { formatValue } from '../formats/formatValue';
import { tokenizeFormula } from '../formulas/tokenizeFormula';
import { getStyleIndex, getUsedRange } from '../store/utils/cells';
import { isDateFormat } from '../store/utils/isDateFormat';
import { type DateUnit, type PivotSource } from '../types/PivotTable';
import {
  type CellValue,
  type GetValue,
  type Range,
  type Sheet,
  type Workbook,
} from '../types/Workbook';
import { getItemKey, type PivotItems, roundDate } from './helpers/items';
import { makeUnique } from './helpers/uniqueNames';

/** What a pivot table reads. */
export type OpenedSource = {
  names: readonly string[];
  /** Nothing if there is no such name. */
  readColumn: (name: string) => SourceColumn | undefined;
  recordCount: number;
};

export type SourceColumn = {
  /** Number format of its first number. */
  format: string;
  /** Only for a field that gathers dates, whose items are numbers. */
  group?: {
    dates: SourceColumn;
    end: number;
    labels: ReadonlyMap<string, string>;
    start: number;
    unit: DateUnit;
  };
  isDate: boolean;
  items: PivotItems;
  /** Key of its value in each record. */
  keys: readonly string[];
  name: string;
  values: readonly (CellValue | undefined)[];
};

type SourceCells = {
  /** Only for a table. */
  names?: readonly string[];
  /** Without the headers of a table, nor its totals. */
  range: Range;
  sheet: Sheet;
};

/** Undefined if the source no longer exists. */
export function findSource(
  { names, sheets, tables }: Workbook,
  source: PivotSource,
): SourceCells | undefined {
  if ('range' in source) {
    const sheet = sheets.find(({ id }) => id === source.sheetId);

    return sheet && { range: source.range, sheet };
  }
  const isNamed = ({ name }: { name: string }) =>
    name.toLowerCase() === source.name.toLowerCase();
  const table = tables.find(isNamed);

  if (table) {
    const { columns, hasNoHeaders, hasTotals, range } = table;
    const sheet = sheets.find(({ id }) => id === table.sheetId);

    return (
      sheet && {
        names: columns,
        range: {
          ...range,
          bottom: range.bottom - (hasTotals ? 1 : 0),
          top: range.top + (hasNoHeaders ? 0 : 1),
        },
        sheet,
      }
    );
  }
  const tokens = tokenizeFormula(names.find(isNamed)?.formula ?? '');
  const [{ range, sheetName }] = tokens.length === 1 ? tokens : [{}];
  const sheet = sheets.find(
    ({ name }) => name.toLowerCase() === sheetName?.toLowerCase(),
  );

  return range && sheet && { range, sheet };
}

/** @throws when it cannot make a pivot table. */
export function openSource(
  workbook: Workbook,
  source: PivotSource,
  getValue: GetValue,
): OpenedSource {
  const cells = findSource(workbook, source);

  if (!cells) {
    throw new Error('The source of this pivot table no longer exists.');
  }
  const { range, sheet } = cells;
  const names = cells.names ?? readNames(workbook, cells, getValue);
  const top = range.top + (cells.names ? 0 : 1);
  // A single empty row counts as much as all the ones under the filled cells
  const bottom = Math.min(range.bottom, getUsedRange(sheet).bottom + 1);
  const recordCount = bottom - top + 1;
  const columns = new Map<string, SourceColumn>();

  if (recordCount <= 0) {
    throw new Error('A pivot table needs at least one row under the names.');
  }

  return {
    names,
    readColumn: (name) => {
      const index = names.indexOf(name);

      if (index >= 0 && !columns.has(name)) {
        columns.set(name, {
          ...readValues(workbook, sheet, getValue, {
            bottom,
            left: range.left + index,
            right: range.left + index,
            top,
          }),
          name,
        });
      }
      return columns.get(name);
    },
    recordCount,
  };
}

function readNames(
  { styles, usesDates1904 }: Workbook,
  { range, sheet }: SourceCells,
  getValue: GetValue,
): string[] {
  const right = Math.min(range.right, getUsedRange(sheet).right);
  const names = Array.from(
    { length: Math.max(right - range.left + 1, 0) },
    (_, index) => {
      const position = { column: range.left + index, row: range.top };

      return formatValue(
        getValue(sheet.id, position),
        styles[getStyleIndex(sheet, position)].format,
        { locale: 'en-US', usesDates1904 },
      ).text;
    },
  );

  if (names.length === 0 || names.some((name) => name.trim() === '')) {
    throw new Error(
      'Each column of the source of a pivot table needs a name in its first row.',
    );
  }
  return makeUnique(names);
}

function readValues(
  { styles }: Workbook,
  sheet: Sheet,
  getValue: GetValue,
  { bottom, left: column, top }: Range,
): Omit<SourceColumn, 'name'> {
  const items = new Map<string, CellValue | undefined>();
  const keys: string[] = [];
  const values: (CellValue | undefined)[] = [];
  let format = 'General';
  let hasFormat = false;
  let isDate = false;

  for (let row = top; row <= bottom; row++) {
    const position = { column, row };
    const value = getValue(sheet.id, position);

    if (!hasFormat && typeof value === 'number') {
      hasFormat = true;
      ({ format } = styles[getStyleIndex(sheet, position)]);
      isDate = isDateFormat(format);
    }
    const item = isDate && typeof value === 'number' ? roundDate(value) : value;
    const key = getItemKey(item);

    if (!items.has(key)) {
      items.set(key, item);
    }
    keys.push(key);
    values.push(value);
  }
  return { format, isDate, items, keys, values };
}
