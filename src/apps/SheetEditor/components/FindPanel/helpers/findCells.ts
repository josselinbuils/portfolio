import { getDisplay } from '../../../store/getDisplay';
import { forEachCell, isFilled } from '../../../store/utils/cells';
import { WHOLE_SHEET } from '../../../store/utils/ranges';
import {
  type Position,
  type Sheet,
  type Workbook,
} from '../../../types/Workbook';

/** Cells whose text or formula has some words, row by row. */
export function findCells(
  workbook: Workbook,
  sheet: Sheet,
  words: string,
): Position[] {
  const lowerWords = words.toLowerCase();
  const positions: Position[] = [];

  if (words === '') {
    return positions;
  }
  forEachCell(sheet, WHOLE_SHEET, (cell, position) => {
    if (
      isFilled(cell) &&
      (getDisplay(workbook, sheet, position)
        .text.toLowerCase()
        .includes(lowerWords) ||
        (cell.formula !== undefined &&
          `=${cell.formula}`.toLowerCase().includes(lowerWords)))
    ) {
      positions.push(position);
    }
  });
  return positions.sort(
    (first, second) => first.row - second.row || first.column - second.column,
  );
}
