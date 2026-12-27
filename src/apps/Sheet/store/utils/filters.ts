import { type FilterColumns } from '../../types/Filter';
import {
  type Position,
  type Sheet,
  type SheetFilter,
  type Table,
  type Workbook,
} from '../../types/Workbook';

/** Filter of a sheet, or of one of its tables. */
export type ListFilter = SheetFilter & { tableName?: string };

/** Hidden name that the files give to the list of a sheet. */
export const FILTER_NAME = '_xlnm._FilterDatabase';

/** Tells which rows are hidden by a filter, that the subtotals and the edits leave out. */
export function createFilterTest(
  sheet: Sheet,
  tables: Workbook['tables'],
): (row: number) => boolean {
  const ranges = getFilters(sheet, tables)
    .filter(({ columns }) => hasCriterion(columns))
    .map(({ range }) => range);

  return (row) =>
    sheet.rows.get(row)?.isHidden === true &&
    ranges.some(({ bottom, top }) => row >= top && row <= bottom);
}

/** Filter that has a button on a cell, with the index of its column. */
export function getFilterAt(
  { tables }: Workbook,
  sheet: Sheet,
  { column, row }: Position,
): { filter: ListFilter; index: number } | undefined {
  const filter = getFilters(sheet, tables).find(
    ({ range }) =>
      row === range.top && column >= range.left && column <= range.right,
  );

  if (!filter) {
    return undefined;
  }
  const index = column - filter.range.left;

  return filter.columns.get(index)?.hasNoButton ? undefined : { filter, index };
}

export function getFilters(
  { filter, id }: Sheet,
  tables: Workbook['tables'],
): ListFilter[] {
  return [
    ...(filter ? [filter] : []),
    ...tables.flatMap((table) => {
      const tableFilter =
        table.sheetId === id ? getTableFilter(table) : undefined;

      return tableFilter ? [{ ...tableFilter, tableName: table.name }] : [];
    }),
  ];
}

/** Without the totals. */
export function getTableFilter({
  filter,
  hasTotals,
  range,
}: Table): SheetFilter | undefined {
  return (
    filter && {
      columns: filter,
      range: { ...range, bottom: range.bottom - (hasTotals ? 1 : 0) },
    }
  );
}

export function hasCriterion(columns: FilterColumns): boolean {
  return columns.values().some(({ criterion }) => criterion !== undefined);
}
