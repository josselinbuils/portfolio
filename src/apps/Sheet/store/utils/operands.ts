import { type FormatOptions } from '../../formats/formatValue';
import { getInputText } from '../../formats/getInputText';
import { parseInput } from '../../formats/parseInput';
import { quoteText } from '../../formulas/getRuleFormula';
import { isPlainNumber } from '../../formulas/helpers/values';
import { tokenizeFormula } from '../../formulas/tokenizeFormula';
import { type Position, type Sheet, type Workbook } from '../../types/Workbook';
import { checkFormula } from '../helpers/checkFormula';
import { completeFormula, isFormula } from './formulaText';

/** What a field of a rule shows for one of its formulas, without = for a single value. */
export function getOperandText(
  formula: string,
  /** Of the cells of the rule. */
  format: string,
  options: FormatOptions,
): string {
  if (isPlainNumber(formula)) {
    return getInputText(Number(formula), format, options);
  }
  return /^"(?:[^"]|"")*"$/.test(formula)
    ? formula.slice(1, -1).replaceAll('""', '"')
    : `=${formula}`;
}

/**
 * Formula of what is typed in a field of a rule, written for its first cell.
 * @throws when it makes no sense.
 */
export function parseOperand(
  text: string,
  workbook: Workbook,
  sheet: Sheet,
  position: Position,
): string {
  if (!isFormula(text)) {
    const { value } = parseInput(text, workbook);

    return typeof value === 'number' ? String(value) : quoteText(text);
  }
  const formula = completeFormula(text).slice(1);

  try {
    checkFormula(formula, workbook, sheet, position);
  } catch (error) {
    throw new Error('There is a mistake in this formula.', { cause: error });
  }
  if (
    tokenizeFormula(formula).some(
      (token) => token.type === 'table' || token.text === '{',
    )
  ) {
    // Excel would not open the file
    throw new Error('A rule cannot use the names of a table, nor braces.');
  }
  return formula;
}
