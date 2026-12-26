import { TEXT_FORMAT } from '../../formats/formatValue';
import { parseInput } from '../../formats/parseInput';
import { type CellStyle } from '../../types/CellStyle';
import {
  type Cell,
  type Position,
  type Sheet,
  type Workbook,
} from '../../types/Workbook';
import { hasIntersection } from '../calculator';
import { getCell } from '../utils/cells';
import { completeFormula, isFormula } from '../utils/formulaText';
import { isDateFormat } from '../utils/isDateFormat';
import { checkFormula } from './checkFormula';
import { getFormulaFormat } from './getFormulaFormat';

const PLAIN_NUMBER = /^[+-]?[\d.,\s]*\d$/;

/** Reads what was typed in a cell, which can change its format. */
export function createTypedCell(
  text: string,
  style: CellStyle,
  workbook: Workbook,
  sheet: Sheet,
  position: Position,
): Omit<Cell, 'styleIndex'> & { style: CellStyle } {
  if (text === '') {
    return { style };
  }
  if (style.format === TEXT_FORMAT) {
    return { style, value: text };
  }
  if (isFormula(text)) {
    const formula = completeFormula(text).slice(1);

    try {
      checkFormula(
        formula,
        workbook,
        sheet,
        position,
        getCell(sheet, position)?.formula,
      );
    } catch (error) {
      throw new Error('There is a mistake in this formula.', { cause: error });
    }
    return {
      formula,
      // The old ones that take a single value of a range still do once edited
      ...(!hasIntersection(sheet.id, position) && { isDynamic: true }),
      style:
        style.format === 'General'
          ? { ...style, format: getFormulaFormat(formula, workbook, sheet) }
          : style,
    };
  }
  const { format, value } = parseInput(
    style.format.includes('%') && PLAIN_NUMBER.test(text) ? `${text}%` : text,
    { usesDates1904: workbook.usesDates1904 },
  );
  const takesFormat =
    format !== undefined &&
    (style.format === 'General' ||
      (isDateFormat(format) && !isDateFormat(style.format)));

  return {
    style: {
      ...style,
      ...(takesFormat && { format }),
      ...(text.includes('\n') && { isWrapped: true }),
    },
    value,
  };
}
