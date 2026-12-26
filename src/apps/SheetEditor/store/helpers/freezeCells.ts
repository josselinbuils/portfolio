import { type Range, type Sheet } from '../../types/Workbook';
import { getFilledRange, getValue } from '../calculator';
import {
  type CellChange,
  getCell,
  getStyleIndex,
  setCells,
} from '../utils/cells';
import { intersectRanges } from '../utils/ranges';

/** Writes the current values of a range in its cells, to copy them whatever changes later. */
export function freezeCells(sheet: Sheet, range: Range): Sheet {
  const changes: CellChange[] = [];

  for (let row = range.top; row <= range.bottom; row++) {
    for (let column = range.left; column <= range.right; column++) {
      const position = { column, row };
      const cell = getCell(sheet, position);
      const value = getValue(sheet.id, position);

      if (cell || value !== undefined) {
        const filledRange =
          cell?.formula === undefined
            ? undefined
            : (getFilledRange(sheet.id, position) ?? cell.arrayRange);

        changes.push({
          cell: {
            ...cell,
            arrayRange: filledRange && intersectRanges(filledRange, range),
            styleIndex: getStyleIndex(sheet, position),
            value,
          },
          position,
        });
      }
    }
  }
  return setCells(sheet, changes);
}
