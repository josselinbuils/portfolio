import { quoteText } from '../../formulas/getRuleFormula';

/** Excel does not open a file that has more. */
const LENGTH_MAX = 255;

/** Values written in the formula of a list, undefined if they are somewhere else. */
export function readListTexts(formula: string): string[] | undefined {
  return /^"(?:[^"]|"")*"$/.test(formula)
    ? formula
        .slice(1, -1)
        .replaceAll('""', '"')
        .split(',')
        .map((text) => text.trim())
        .filter(Boolean)
    : undefined;
}

/** @throws when the values cannot be written in a formula. */
export function writeListTexts(texts: readonly string[]): string {
  const text = texts.join(',');

  if (texts.some((item) => item.includes(','))) {
    throw new Error(
      'A value with a comma cannot be typed here. Take the values from cells.',
    );
  }
  if (text.length > LENGTH_MAX) {
    throw new Error(
      'These values are too long to be typed here. Take them from cells.',
    );
  }
  return quoteText(text);
}
