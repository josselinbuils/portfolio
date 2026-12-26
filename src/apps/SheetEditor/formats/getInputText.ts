import { type CellValue } from '../types/Workbook';
import {
  DATE_FORMAT,
  type FormatOptions,
  formatValue,
  TEXT_FORMAT,
} from './formatValue';
import { getLocale } from './helpers/getLocale';
import { type FormatSection, parseFormat } from './helpers/parseFormat';
import { parseInput } from './parseInput';

/** Any larger number has more digits than the ones that parseInput takes. */
const MAX_PLAIN_NUMBER = 1e15;
const HALF_SECOND = 0.5 / 86_400;

/** Text to edit in a cell, which parseInput reads back as the same value. */
export function getInputText(
  value: CellValue | undefined,
  format: string,
  options: FormatOptions,
): string {
  if (typeof value === 'string') {
    // In a text cell, what is typed is never read as something else
    if (format === TEXT_FORMAT) {
      return value;
    }
    return value.startsWith('=') || parseInput(value, options).value !== value
      ? `'${value}`
      : value;
  }
  if (typeof value !== 'number') {
    return formatValue(value, format, options).text;
  }
  const [section] = parseFormat(format);

  return (
    (section.isDate && getDateText(value, section, options)) ||
    getNumberText(value, section, options)
  );
}

function getDateText(
  value: number,
  { tokens }: FormatSection,
  options: FormatOptions,
): string | undefined {
  const isElapsed = tokens.some(({ type }) => type === 'elapsed');
  const hasDate =
    value >= 1 ||
    tokens.some(({ text, type }) => type === 'date' && /^[dmy]/.test(text));
  const time = value % 1 ? 'h:mm:ss' : '';
  const dateFormats = hasDate
    ? [DATE_FORMAT, 'yyyy-mm-dd'].map((dateFormat) => [dateFormat, time])
    : [['h:mm:ss']];

  return (isElapsed ? [['[h]:mm:ss']] : dateFormats)
    .map((formats) =>
      formats
        .filter(Boolean)
        .map((format) => formatValue(value, format, options).text)
        .join(' '),
    )
    .find((text) => {
      const { value: readValue } = parseInput(text, options);

      return (
        typeof readValue === 'number' &&
        Math.abs(readValue - value) <= HALF_SECOND
      );
    });
}

function getNumberText(
  value: number,
  { tokens }: FormatSection,
  { locale }: FormatOptions,
): string {
  const isPercent = tokens.some(({ type }) => type === 'percent');
  const number = Number((isPercent ? value * 100 : value).toPrecision(15));
  const text =
    Math.abs(number) < MAX_PLAIN_NUMBER
      ? String(number)
      : number.toExponential();

  return (
    text.replace('.', getLocale(locale).decimal).toUpperCase() +
    (isPercent ? '%' : '')
  );
}
