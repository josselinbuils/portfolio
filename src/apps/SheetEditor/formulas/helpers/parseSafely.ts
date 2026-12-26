import { type Expression, parseFormula } from '../parseFormula';

/** Undefined if the formula makes no sense. */
export function parseSafely(formula: string): Expression | undefined {
  try {
    return parseFormula(formula);
  } catch (error) {
    if (error instanceof SyntaxError) {
      return undefined;
    }
    throw error;
  }
}
