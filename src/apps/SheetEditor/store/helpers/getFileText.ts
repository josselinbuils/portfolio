import { formatValue } from '../../formats/formatValue';
import { getLocale } from '../../formats/helpers/getLocale';
import { type CellValue } from '../../types/Workbook';
import { isDateFormat } from '../utils/isDateFormat';

const PLAIN_FORMAT = /^0(?:\.0+)?$/;

/**
 * What a text file has for a value: all the digits of the numbers, with a point
 * unless the semicolons between the cells tell that the commas are in the numbers.
 */
export function getFileText(
  value: CellValue | undefined,
  format: string,
  separator: string | undefined,
): string {
  const isNumber = typeof value === 'number' && !isDateFormat(format);
  const locale =
    isNumber && (separator !== ';' || PLAIN_FORMAT.test(format))
      ? 'en-US'
      : undefined;

  return isNumber && format === 'General'
    ? String(value).replace('.', getLocale(locale).decimal)
    : formatValue(value, format, { locale, usesDates1904: false }).text;
}
