import { moveFormula } from '../../formulas/moveFormula';
import {
  type Cell,
  type Position,
  type Range,
  type Sheet,
} from '../../types/Workbook';
import { getArrayRanges, getCell } from '../utils/cells';
import {
  getTopLeft,
  intersectRanges,
  isInRange,
  isSingleCell,
  moveRange,
  WHOLE_SHEET,
} from '../utils/ranges';

/** Gives the content that the cells of a range have once copied at some distance. */
export function createCellCopier(
  sheet: Sheet,
  range: Range,
): (
  position: Position,
  distance: { columns: number; rows: number },
) => Omit<Cell, 'styleIndex'> {
  // Their formula is copied too, and fills the other cells again
  const filledRanges = getArrayRanges(sheet).filter(
    (item) => !isSingleCell(item) && isInRange(range, getTopLeft(item)),
  );

  return (position, distance) => {
    const { arrayRange, formula, isDynamic, value } =
      getCell(sheet, position) ?? {};

    if (formula === undefined) {
      return filledRanges.some((item) => isInRange(item, position))
        ? {}
        : { value };
    }
    return {
      formula: moveFormula(formula, distance),
      value,
      ...(isDynamic && { isDynamic }),
      // A dynamic formula finds by itself the cells that it fills
      ...(arrayRange &&
        (!isDynamic || isSingleCell(arrayRange)) && {
          arrayRange: intersectRanges(
            moveRange(arrayRange, distance),
            WHOLE_SHEET,
          ),
        }),
    };
  };
}
