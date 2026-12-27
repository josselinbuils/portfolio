import { isSameRange } from '../../store/utils/ranges';
import { type Cell, type Workbook } from '../../types/Workbook';

export type CellChange = {
  /** Undefined if it was removed. */
  cell: Cell | undefined;
  column: number;
  row: number;
  sheetId: string;
};

/** Cells whose formula or typed value is not the same, found by skipping all that the workbooks share. */
export function findCellChanges(
  previousWorkbook: Workbook,
  workbook: Workbook,
): { changes: CellChange[]; hasHiddenChanges: boolean } {
  const changes: CellChange[] = [];
  const previousSheets = new Map(
    previousWorkbook.sheets.map((sheet) => [sheet.id, sheet]),
  );
  let hasHiddenChanges = false;

  for (const { id: sheetId, rows } of workbook.sheets) {
    const previousRows = previousSheets.get(sheetId)?.rows;

    if (previousRows === rows) {
      continue;
    }
    for (const row of new Set([
      ...(previousRows?.keys() ?? []),
      ...rows.keys(),
    ])) {
      const previousRow = previousRows?.get(row);
      const { cells, isHidden } = rows.get(row) ?? {};

      if (Boolean(previousRow?.isHidden) !== Boolean(isHidden)) {
        hasHiddenChanges = true;
      }
      if (previousRow?.cells === cells) {
        continue;
      }
      for (const column of previousRow?.cells.keys() ?? []) {
        if (!cells?.has(column)) {
          changes.push({ cell: undefined, column, row, sheetId });
        }
      }
      for (const [column, cell] of cells ?? []) {
        if (!hasSameContent(previousRow?.cells.get(column), cell)) {
          changes.push({ cell, column, row, sheetId });
        }
      }
    }
  }
  return { changes, hasHiddenChanges };
}

function hasSameContent(previousCell: Cell | undefined, cell: Cell): boolean {
  if (previousCell === cell) {
    return true;
  }
  if (previousCell?.formula !== cell.formula) {
    return false;
  }
  if (cell.formula === undefined) {
    return previousCell?.value === cell.value;
  }
  const previousRange = previousCell?.arrayRange;

  return previousRange && cell.arrayRange
    ? isSameRange(previousRange, cell.arrayRange)
    : previousRange === cell.arrayRange;
}
