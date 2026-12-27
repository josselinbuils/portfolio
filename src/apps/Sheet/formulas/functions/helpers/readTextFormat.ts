import { type Locale } from '../../../formats/helpers/getLocale';

/** Letters of the days and the years in the formats of some languages. */
const DATE_LETTERS: Record<string, Record<string, string> | undefined> = {
  de: { j: 'y', t: 'd' },
  es: { a: 'y' },
  fr: { a: 'y', j: 'd' },
  it: { a: 'y', g: 'd' },
  nl: { j: 'y' },
  pt: { a: 'y' },
};
/** The letters and the separators that have a meaning, after all that is kept. */
const PARTS =
  /"[^"]*"|\\.|\[[^\]]*\]|am\/pm|a\/p|general|(?<letter>[a-z])|(?<=[#0?])(?<separator>[.,\s])(?=[#0?])/gi;

/**
 * Format written in a formula, in English or in the language of the visitor,
 * such as jj/mm/aaaa or # ##0,00, in the syntax of the files.
 */
export function readTextFormat(
  format: string,
  { decimal, language }: Locale,
): string {
  const letters = DATE_LETTERS[language] ?? {};
  const lastSeparator = [...format.matchAll(PARTS)].findLast(
    ({ groups }) => groups?.separator,
  )?.groups?.separator;
  const hasLocalNumbers =
    decimal === ',' &&
    (/#\.##/.test(format) || (!/#,##/.test(format) && lastSeparator !== '.'));

  return format.replace(
    PARTS,
    (match, letter: string | undefined, separator: string | undefined) => {
      if (letter) {
        return letters[letter.toLowerCase()] ?? match;
      }
      if (separator && hasLocalNumbers) {
        return separator === decimal ? '.' : ',';
      }
      return match;
    },
  );
}
