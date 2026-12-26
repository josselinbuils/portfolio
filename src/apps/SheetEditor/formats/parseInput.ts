import { type CellValue } from '../types/Workbook';
import {
  DATE_FORMAT,
  DATE_TIME_FORMAT,
  type FormatOptions,
} from './formatValue';
import { getSerial } from './helpers/dateSerial';
import { getLocale, type Locale } from './helpers/getLocale';

export type ParsedInput = { format?: string; value?: CellValue };

type Groups = Record<string, string | undefined>;

const DAY_SECONDS = 86_400;
const ERROR_REGEX =
  /^#(?:CALC!|DIV\/0!|N\/A|NAME\?|NULL!|NUM!|REF!|SPILL!|VALUE!)$/i;
/** More digits would be lost, such as the ones of a card number. */
const MAX_DIGITS = 15;
/** Such as -$1,234.50, (12), 1e5 or 3,5 % */
const NUMBER_REGEX =
  /^(?<open>\(?)(?<sign>[+-]?)(?<prefix>[$£¥€]?)\s?(?<innerSign>[+-]?)(?<digits>[\d\s.,'’]*\d[.,]?)(?:e(?<exponent>[+-]?\d{1,3}))?(?<suffix>(?:\s?[%$£¥€])?)(?<close>\)?)$/i;
/** Such as 1 3/4, as 3/4 alone is a date. */
const FRACTION_REGEX = /^([+-]?)(\d{1,12})\s(\d{1,3})\/(\d{1,3})$/;
const TIME_REGEX =
  /(?:^|[\sT])(?<hours>\d{1,4})(?::(?<minutes>[0-5]\d)(?::(?<seconds>[0-5]\d))?)?(?:\s?(?<meridiem>[ap]m))?$/i;

/** Reads what is typed in a cell, but for the formulas. What is not clearly something else is a text. */
export function parseInput(
  text: string,
  { locale: tag, usesDates1904 }: FormatOptions,
): ParsedInput {
  if (!text) {
    return {};
  }
  if (text.startsWith("'")) {
    return { value: text.slice(1) };
  }
  const locale = getLocale(tag);
  // Some languages have marks of the writing direction in their dates
  const content = text.replaceAll(/[\u200E\u200F]/g, '').trim();

  if (/^(?:true|false)$/i.test(content)) {
    return { value: content.toLowerCase() === 'true' };
  }
  if (ERROR_REGEX.test(content)) {
    return { value: { error: content.toUpperCase() } };
  }
  return (
    parseNumber(content, locale) ??
    parseFraction(content) ??
    parseDateTime(content, locale, usesDates1904) ?? { value: text }
  );
}

/** Starts at 1, 0 if there is no such month. */
function findMonth(name: string, { months }: Locale): number {
  const simplify = (text: string) =>
    text
      .normalize('NFD')
      .replaceAll(/[\u0300-\u036F.]/g, '')
      .toLowerCase();

  return (
    ([...months, ...getLocale('en-US').months].findIndex(({ long, short }) =>
      [long, short].some((month) => simplify(month) === simplify(name)),
    ) %
      12) +
    1
  );
}

function parseDate(
  text: string,
  locale: Locale,
  usesDates1904: boolean,
): ParsedInput | undefined {
  const [, first, separator, second, third] =
    /^(\d{1,4})([./-])\s?(\d{1,2})\2\s?(\d{1,4})\.?$/.exec(text) ?? [];
  let parts: Groups | undefined;

  if (first) {
    const order = first.length === 4 ? 'ymd' : locale.dateOrder;

    parts = { [order[0]]: first, [order[1]]: second, [order[2]]: third };
  } else {
    parts = (
      /^(?<d>\d{1,2})\.?[\s-](?:de\s)?(?<m>\p{L}+)\.?[\s-](?:de\s)?(?<y>\d{4}|\d{2})$/u.exec(
        text,
      ) ?? /^(?<m>\p{L}+)\.?\s(?<d>\d{1,2}),?\s(?<y>\d{4})$/u.exec(text)
    )?.groups;
  }
  if (!parts) {
    return parsePartialDate(text, locale, usesDates1904);
  }
  const { d = '', m = '', y = '' } = parts;

  if (
    d.length > 2 ||
    // Two digits are clearly a year only between slashes: 1.2.30 may be a version
    (y.length !== 4 && (y.length !== 2 || /[.-]/.test(separator)))
  ) {
    return undefined;
  }
  const year = Number(y);
  const value = getSerial(
    {
      day: Number(d),
      month: first ? Number(m) : findMonth(m, locale),
      year: y.length === 4 ? year : year + (year < 30 ? 2000 : 1900),
    },
    usesDates1904,
  );

  return value === undefined
    ? undefined
    : { format: first ? DATE_FORMAT : 'd-mmm-yy', value };
}

function parseDateTime(
  text: string,
  locale: Locale,
  usesDates1904: boolean,
): ParsedInput | undefined {
  const match = TIME_REGEX.exec(text);
  const { hours, meridiem, minutes, seconds }: Groups = match?.groups ?? {};

  if (!match || (!minutes && !meridiem)) {
    return parseDate(text, locale, usesDates1904);
  }
  const dateText = text.slice(0, match.index).replace(/,$/, '');
  const date = parseDate(dateText, locale, usesDates1904);
  let hour = Number(hours);

  if (
    (dateText && (!date || hour > 23)) ||
    (meridiem && (hour < 1 || hour > 12))
  ) {
    return undefined;
  }
  if (meridiem) {
    hour = (hour % 12) + (/p/i.test(meridiem) ? 12 : 0);
  }
  const time =
    (hour * 3600 + Number(minutes || 0) * 60 + Number(seconds || 0)) /
    DAY_SECONDS;

  if (date) {
    return { format: DATE_TIME_FORMAT, value: Number(date.value) + time };
  }
  return {
    format:
      hour > 23
        ? '[h]:mm:ss'
        : `h:mm${seconds ? ':ss' : ''}${meridiem ? ' AM/PM' : ''}`,
    value: time,
  };
}

/** Splits the digits, or gives nothing if the locale does not write numbers so. */
function parseDigits(
  text: string,
  { decimal, group }: Locale,
): { decimals: string; hasGroups: boolean; integer: string } | undefined {
  const groupRegex =
    { "'": "['’]", ',': ',', '.': '\\.', '’': "['’]" }[group] ?? '\\s';
  // A point is clear too where it has no other meaning
  const decimalRegex = /[.,]/.test(group) ? `\\${decimal}` : '[.,]';
  const match = new RegExp(
    `^(\\d*|\\d{1,3}(?:${groupRegex}\\d{3})+)(?:${decimalRegex}(\\d*))?$`,
  ).exec(text);

  if (!match) {
    return undefined;
  }
  const integer = match[1].replaceAll(/\D/g, '');

  return {
    decimals: match.at(2) ?? '',
    hasGroups: integer !== match[1],
    integer,
  };
}

/** A fraction after an integer, shown as it was typed. */
function parseFraction(text: string): ParsedInput | undefined {
  const [, sign, integer, numerator, denominator] =
    FRACTION_REGEX.exec(text) ?? [];

  if (!Number(denominator)) {
    return undefined;
  }
  const value = Number(integer) + Number(numerator) / Number(denominator);
  const digits = '?'.repeat(denominator.length);

  return {
    format: `# ${digits}/${digits}`,
    value: sign === '-' ? -value : value,
  };
}

function parseNumber(text: string, locale: Locale): ParsedInput | undefined {
  const {
    close,
    digits = '',
    exponent = '0',
    innerSign = '',
    open,
    prefix,
    sign = '',
    suffix = '',
  }: Groups = NUMBER_REGEX.exec(text)?.groups ?? {};
  const number = digits && parseDigits(digits, locale);
  const signs = `${open && '-'}${sign}${innerSign}`;

  if (
    !number ||
    signs.length > 1 ||
    Boolean(open) !== Boolean(close) ||
    (prefix && suffix) ||
    number.integer.replace(/^0+/, '').length > MAX_DIGITS
  ) {
    return undefined;
  }
  const { decimals, hasGroups, integer } = number;
  const isPercent = suffix.endsWith('%');
  const value = Number(
    `${signs}${integer}.${decimals}0e${Number(exponent) - (isPercent ? 2 : 0)}`,
  );

  if (!Number.isFinite(value)) {
    return undefined;
  }
  const decimalsFormat = decimals && '.00';
  let format: string | undefined;

  if (isPercent) {
    format = `0${decimalsFormat}%`;
  } else if (prefix) {
    format = `"${prefix}"#,##0${decimalsFormat}`;
  } else if (suffix) {
    format = `#,##0${decimalsFormat}"${suffix}"`;
  } else if (exponent !== '0') {
    format = '0.00E+00';
  } else if (hasGroups) {
    format = `#,##0${decimalsFormat}`;
  }
  // Minus zero is not a value of the cells
  return { format, value: value || 0 };
}

/** A day of this year, or the first day of a month. */
function parsePartialDate(
  text: string,
  locale: Locale,
  usesDates1904: boolean,
): ParsedInput | undefined {
  const [, first, second] = /^(\d{1,2})\/(\d{1,2})$/.exec(text) ?? [];
  const isMonthFirst =
    locale.dateOrder.indexOf('m') < locale.dateOrder.indexOf('d');
  const [day, month] = isMonthFirst ? [second, first] : [first, second];
  const {
    d = '1',
    m = '',
    y,
  }: Groups = first
    ? { d: day, m: month }
    : ((
        /^(?<d>\d{1,2})\.?[\s-](?:de\s)?(?<m>\p{L}+)\.?$/u.exec(text) ??
        /^(?<m>\p{L}+)\.?[\s-](?:de\s)?(?<y>\d{4})$/u.exec(text) ??
        /^(?<m>\p{L}+)\.?[\s-](?<d>\d{1,2})$/u.exec(text)
      )?.groups ?? {});
  const value = getSerial(
    {
      day: Number(d),
      month: first ? Number(m) : findMonth(m, locale),
      year: y ? Number(y) : new Date().getFullYear(),
    },
    usesDates1904,
  );

  return value === undefined
    ? undefined
    : { format: y ? 'mmm-yy' : 'd-mmm', value };
}
