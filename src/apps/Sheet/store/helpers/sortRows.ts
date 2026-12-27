import {
  type Position,
  type Range,
  type Sheet,
  type Workbook,
} from '../../types/Workbook';
import { getValue } from '../calculator';
import {
  type CellChange,
  getArrayRanges,
  getCell,
  getStyleIndex,
  updateSheet,
} from '../utils/cells';
import { compareValues } from '../utils/compareValues';
import { createFilterTest } from '../utils/filters';
import { intersects, isInRange, isSingleCell } from '../utils/ranges';
import { checkAttachments } from './checkAttachments';
import { createCellCopier } from './createCellCopier';
import { editCells } from './editCells';
import { replaceAttachments } from './replaceAttachments';

/** Blank cells go last in both directions, and the rows hidden by a filter stay where they are. */
export function sortRows(
  workbook: Workbook,
  sheet: Sheet,
  range: Range,
  column: number,
  isDescending: boolean,
): Workbook {
  if (sheet.merges.some((merge) => intersects(merge, range))) {
    throw new Error('Merged cells cannot be sorted.');
  }
  if (
    getArrayRanges(sheet).some(
      (array) => !isSingleCell(array) && intersects(array, range),
    )
  ) {
    throw new Error('Array formulas cannot be sorted.');
  }
  const { bottom, top } = getSortedRange(workbook, sheet, range, column);
  const direction = isDescending ? -1 : 1;
  const isFiltered = createFilterTest(sheet, workbook.tables);
  const rows = Array.from(
    { length: bottom - top + 1 },
    (_, index) => top + index,
  ).filter((row) => !isFiltered(row));
  const sortedRows = rows
    .map((row) => ({ row, value: getValue(sheet.id, { column, row }) }))
    .toSorted(
      (first, second) =>
        compareValues(first.value, second.value) *
        (first.value === undefined || second.value === undefined
          ? 1
          : direction),
    );
  const copyCell = createCellCopier(sheet, range);
  const changes: CellChange[] = [];
  const newRows = new Map(
    sortedRows.map(({ row }, index) => [row, rows[index]]),
  );
  const isMoved = (position: Position) =>
    isInRange(range, position) && newRows.has(position.row);

  sortedRows.forEach(({ row }, index) => {
    const newRow = rows[index];

    if (row === newRow) {
      return;
    }
    for (let cellColumn = range.left; cellColumn <= range.right; cellColumn++) {
      const position = { column: cellColumn, row };

      changes.push({
        cell: getCell(sheet, position) && {
          ...copyCell(position, { columns: 0, rows: newRow - row }),
          styleIndex: getStyleIndex(sheet, position),
        },
        position: { column: cellColumn, row: newRow },
      });
    }
  });
  if (changes.length === 0) {
    return workbook;
  }
  checkAttachments(sheet, { ...range, bottom, top });

  return updateSheet(
    editCells(workbook, sheet.id, changes),
    sheet.id,
    (newSheet) => ({
      ...newSheet,
      ...replaceAttachments(sheet, isMoved, sheet, (position) =>
        isMoved(position)
          ? [{ ...position, row: newRows.get(position.row) ?? position.row }]
          : [],
      ),
    }),
  );
}

/** Without the headers, nor the totals of a table. */
function getSortedRange(
  { styles, tables }: Workbook,
  sheet: Sheet,
  range: Range,
  column: number,
): Range {
  const table = tables.find(
    (item) => item.sheetId === sheet.id && intersects(item.range, range),
  );

  if (table) {
    return {
      ...range,
      bottom: Math.min(
        range.bottom,
        table.range.bottom - (table.hasTotals ? 1 : 0),
      ),
      top: Math.max(range.top, table.range.top + (table.hasNoHeaders ? 0 : 1)),
    };
  }
  return {
    ...range,
    top: range.top + (hasHeaders(styles, sheet, range, column) ? 1 : 0),
  };
}

/** Whether the first row of a list seems to be its titles. */
function hasHeaders(
  styles: Workbook['styles'],
  sheet: Sheet,
  { bottom, left, right, top }: Range,
  sortedColumn: number,
): boolean {
  if (top === bottom) {
    return false;
  }
  if (sheet.filter?.range.top === top) {
    return true;
  }
  const getContent = (column: number) => {
    const [first, second] = [top, top + 1].map((row) => {
      const position = { column, row };

      return {
        isBold: styles[getStyleIndex(sheet, position)].isBold === true,
        type: typeof getValue(sheet.id, position),
      };
    });

    return {
      first: first.type,
      hasNewStyle: first.isBold !== second.isBold,
      isTitle:
        first.type === 'string' &&
        !['string', 'undefined'].includes(second.type),
    };
  };
  const sorted = getContent(sortedColumn);

  if (sorted.isTitle || (sorted.first === 'string' && sorted.hasNewStyle)) {
    return true;
  }
  const contents = Array.from({ length: right - left + 1 }, (_, index) =>
    getContent(left + index),
  );

  return (
    contents.every(({ first }) => ['string', 'undefined'].includes(first)) &&
    contents.some(({ isTitle }) => isTitle)
  );
}
