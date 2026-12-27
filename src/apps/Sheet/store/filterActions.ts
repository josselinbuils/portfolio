import { getAddress, quoteSheetName } from '../formulas/addresses';
import { type FilterColumns, type FilterCriterion } from '../types/Filter';
import { type Range, type Sheet, type Workbook } from '../types/Workbook';
import { edit, getActiveSheet, getSelection } from './documentActions';
import { filterRows } from './helpers/filterRows';
import { sortRows } from './helpers/sortRows';
import { type SheetState, useSheetStore } from './useSheetStore';
import {
  getRegion,
  getUsedRange,
  hasContent,
  updateSheet,
} from './utils/cells';
import { FILTER_NAME, getFilters, type ListFilter } from './utils/filters';
import {
  intersectRanges,
  intersects,
  isInRange,
  isSingleCell,
} from './utils/ranges';

const { getState } = useSheetStore;

/** Without the criteria on some columns, which are about to be removed. */
export function clearCriteria(
  workbook: Workbook,
  sheet: Sheet,
  { left, right }: Pick<Range, 'left' | 'right'>,
): Workbook {
  return getFilters(sheet, workbook.tables).reduce((result, filter) => {
    const columns = new Map(filter.columns);

    for (const [index, { criterion }] of filter.columns) {
      const column = filter.range.left + index;

      if (criterion && column >= left && column <= right) {
        columns.delete(index);
      }
    }
    return columns.size < filter.columns.size
      ? setFilter(result, sheet.id, filter, columns)
      : result;
  }, workbook);
}

/** Filter that the toolbar adds or removes. */
export function getActiveFilter(
  state: SheetState = getState(),
): ListFilter | undefined {
  const sheet = getActiveSheet(state);
  const { active } = getSelection(state);
  const { tables } = state.history.present.workbook;
  const table = findTable(tables, sheet, active);

  return getFilters(sheet, tables).find(
    ({ tableName }) => tableName === table?.name,
  );
}

/** With the rows written under the list of a sheet since it was filtered. */
export function getListRange(
  sheet: Sheet,
  { range, tableName }: ListFilter,
): Range {
  let { bottom } = range;

  while (
    tableName === undefined &&
    hasContent(sheet, { ...range, bottom: bottom + 1, top: bottom + 1 })
  ) {
    bottom++;
  }
  return { ...range, bottom };
}

/** Filters a list by one of its columns, or no longer. */
export function setCriterion(
  filter: ListFilter,
  index: number,
  criterion: FilterCriterion | undefined,
): void {
  edit((workbook, sheet) => {
    const columns = new Map(filter.columns);
    const { criterion: _, ...column } = columns.get(index) ?? {};

    if (criterion) {
      columns.set(index, { criterion, ...column });
    } else if (column.hasNoButton) {
      columns.set(index, column);
    } else {
      columns.delete(index);
    }
    return setFilter(
      workbook,
      sheet.id,
      { ...filter, range: getListRange(sheet, filter) },
      columns,
    );
  });
}

export function sortList(
  filter: ListFilter,
  index: number,
  isDescending: boolean,
): void {
  edit((workbook, sheet) => {
    const range = getListRange(sheet, filter);
    const bottom = Math.min(range.bottom, getUsedRange(sheet).bottom);

    return sortRows(
      workbook,
      sheet,
      { ...range, bottom },
      range.left + index,
      isDescending,
    );
  });
}

/** Puts filter buttons on the headers of the list around the active cell, or removes them. */
export function toggleFilter(): void {
  const filter = getActiveFilter();
  const { active, ranges } = getSelection(getState());

  edit((workbook, sheet) => {
    if (filter) {
      return setFilter(workbook, sheet.id, filter, undefined);
    }
    const { tables } = workbook;
    const table = findTable(tables, sheet, active);

    if (table?.hasNoHeaders) {
      throw new Error(`The table ${table.name} has no headers to filter.`);
    }
    if (table) {
      return updateTable(workbook, table.name, new Map());
    }
    const selected = ranges[ranges.length - 1];
    const range = isSingleCell(selected)
      ? getRegion(sheet, active)
      : intersectRanges(selected, getUsedRange(sheet));

    if (!range || !hasContent(sheet, range)) {
      throw new Error('Select a cell of the list to filter.');
    }
    if (
      tables.some(
        ({ range: tableRange, sheetId }) =>
          sheetId === sheet.id && intersects(tableRange, range),
      )
    ) {
      throw new Error('A table has its own filter: select one of its cells.');
    }
    return setFilter(
      workbook,
      sheet.id,
      { columns: new Map(), range },
      new Map(),
    );
  });
}

function findTable(
  tables: Workbook['tables'],
  { id }: Sheet,
  position: { column: number; row: number },
) {
  return tables.find(
    ({ range, sheetId }) => sheetId === id && isInRange(range, position),
  );
}

/** Changes the criteria of a filter, or removes it. */
function setFilter(
  workbook: Workbook,
  sheetId: string,
  { columns: previousColumns, range, tableName }: ListFilter,
  columns: FilterColumns | undefined,
): Workbook {
  const newWorkbook = updateSheet(workbook, sheetId, (sheet) => ({
    ...filterRows(
      workbook,
      sheet,
      { columns: columns ?? new Map(), range },
      previousColumns,
    ),
    ...(tableName === undefined && {
      filter: columns && { columns, range },
    }),
  }));

  if (tableName !== undefined) {
    return updateTable(newWorkbook, tableName, columns);
  }
  const { bottom, left, right, top } = range;
  const corners = [
    { column: left, row: top },
    { column: right, row: bottom },
  ].map((corner) => getAddress(corner).replace(/([A-Z]+)(\d+)/, '$$$1$$$2'));
  const { name = '' } = workbook.sheets.find(({ id }) => id === sheetId) ?? {};

  return {
    ...newWorkbook,
    names: [
      ...workbook.names.filter(
        (item) => item.name !== FILTER_NAME || item.sheetId !== sheetId,
      ),
      ...(columns
        ? [
            {
              formula: `${quoteSheetName(name)}!${corners.join(':')}`,
              name: FILTER_NAME,
              sheetId,
            },
          ]
        : []),
    ],
  };
}

function updateTable(
  workbook: Workbook,
  tableName: string,
  filter: FilterColumns | undefined,
): Workbook {
  return {
    ...workbook,
    tables: workbook.tables.map((table) =>
      table.name === tableName ? { ...table, filter } : table,
    ),
  };
}
