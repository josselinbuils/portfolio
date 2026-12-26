import { type Workbook } from '../../types/Workbook';
import {
  type CellChange,
  getArrayRanges,
  getSheet,
  getStyleIndex,
  setCells,
  updateSheet,
} from '../utils/cells';
import {
  getTopLeft,
  isInRange,
  isSamePosition,
  isSingleCell,
} from '../utils/ranges';
import { updateTableHeaders } from './updateTableHeaders';

/** @throws when only a part of an array formula would change. */
export function editCells(
  workbook: Workbook,
  sheetId: string,
  changes: readonly CellChange[],
): Workbook {
  const sheet = getSheet(workbook, sheetId);
  const changedArrays = getArrayRanges(sheet).filter(
    (range) =>
      !isSingleCell(range) &&
      changes.some(({ position }) => isInRange(range, position)),
  );
  // Without its first cell, which has the formula, the others go too
  const clearedCells = changedArrays.flatMap((range): CellChange[] => {
    if (
      !changes.some(({ position }) =>
        isSamePosition(position, getTopLeft(range)),
      )
    ) {
      throw new Error('A part of an array formula cannot be changed.');
    }
    const cells: CellChange[] = [];

    for (let { row } = getTopLeft(range); row <= range.bottom; row++) {
      for (let column = range.left; column <= range.right; column++) {
        const position = { column, row };
        cells.push({
          cell: { styleIndex: getStyleIndex(sheet, position) },
          position,
        });
      }
    }
    return cells;
  });

  return updateTableHeaders(
    updateSheet(workbook, sheetId, () =>
      setCells(sheet, [...clearedCells, ...changes]),
    ),
    sheet,
  );
}
