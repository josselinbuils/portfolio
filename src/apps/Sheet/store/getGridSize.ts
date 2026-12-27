import { getObjectSpan } from '../file/helpers/changes';
import { type Sheet, type StructureChange } from '../types/Workbook';
import { getFilledRange } from './calculator';
import { forEachCell } from './utils/cells';
import { isWholeColumns, isWholeRows, WHOLE_SHEET } from './utils/ranges';

export type GridSize = { columns: number; rows: number };

/** Up to Z. */
const COLUMNS_MIN = 26;
const ROWS_MIN = 1000;

/** Rows and columns that a sheet shows: a first part, and more if something is beyond. */
export function getGridSize(sheet: Sheet): GridSize {
  const { merges, objects } = sheet;
  let columns = COLUMNS_MIN + getAddedLines(sheet, 'column');
  let rows = ROWS_MIN + getAddedLines(sheet, 'row');

  function include(column: number, row: number) {
    columns = Math.max(columns, column + 1);
    rows = Math.max(rows, row + 1);
  }

  forEachCell(sheet, WHOLE_SHEET, ({ formula }, position) => {
    const range =
      formula === undefined ? undefined : getFilledRange(sheet.id, position);

    include(range?.right ?? position.column, range?.bottom ?? position.row);
  });
  for (const merge of merges) {
    if (!isWholeColumns(merge) && !isWholeRows(merge)) {
      include(merge.right, merge.bottom);
    }
  }
  for (const object of objects) {
    include(
      getObjectSpan(sheet, object, 'column').end.index,
      getObjectSpan(sheet, object, 'row').end.index,
    );
  }
  return { columns, rows };
}

function getAddedLines(
  { changes = [] }: Sheet,
  axis: StructureChange['axis'],
): number {
  return changes.reduce(
    (count, change) =>
      change.axis === axis
        ? Math.max(
            count + (change.type === 'insert' ? change.count : -change.count),
            0,
          )
        : count,
    0,
  );
}
