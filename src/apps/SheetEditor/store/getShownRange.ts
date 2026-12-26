import { type Range, type Sheet } from '../types/Workbook';
import { getFilledRange } from './calculator';
import { forEachCell, getUsedRange } from './utils/cells';
import { joinRanges } from './utils/ranges';

/** Range of the filled cells, with the ones that only the formulas fill. */
export function getShownRange(sheet: Sheet): Range {
  let range = getUsedRange(sheet);

  forEachCell(sheet, range, ({ formula }, position) => {
    const filledRange =
      formula === undefined ? undefined : getFilledRange(sheet.id, position);

    if (filledRange) {
      range = joinRanges(range, filledRange);
    }
  });
  return range;
}
