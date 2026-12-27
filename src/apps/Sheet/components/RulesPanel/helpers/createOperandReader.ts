import { getStyleIndex } from '../../../store/utils/cells';
import { getOperandText } from '../../../store/utils/operands';
import { getTopLeft } from '../../../store/utils/ranges';
import { type Range, type Sheet, type Workbook } from '../../../types/Workbook';

/** Shows the formulas of a rule as they are typed, with the dates of its first cell. */
export function createOperandReader(
  workbook: Workbook,
  sheet: Sheet,
  ranges: readonly Range[],
): (formula: string) => string {
  const { format } =
    workbook.styles[getStyleIndex(sheet, getTopLeft(ranges[0]))];

  return (formula) => getOperandText(formula, format, workbook);
}
