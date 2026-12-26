export type Locale = {
  /** Formats of the dates as they are usually written, such as m/d/yyyy. */
  dateFormat: string;
  /** Order of the parts of a date, such as mdy. */
  dateOrder: string;
  dateTimeFormat: string;
  decimal: string;
  group: string;
  /** Such as fr. */
  language: string;
  longDateFormat: string;
  months: readonly Name[];
  timeFormat: string;
  weekdays: readonly Name[];
};

type Name = { long: string; short: string };

const locales = new Map<string | undefined, Locale>();

/** Gives the locale of the visitor if there is no such one. */
export function getLocale(tag?: string): Locale {
  let locale = locales.get(tag);

  if (!locale) {
    try {
      locale = createLocale(tag);
    } catch {
      locale = createLocale(undefined);
    }
    locales.set(tag, locale);
  }
  return locale;
}

function createLocale(tag: string | undefined): Locale {
  const numberFormat = new Intl.NumberFormat(tag, { numberingSystem: 'latn' });
  // With enough digits for the locales that do not group the short numbers
  const numberParts = numberFormat.formatToParts(1234567.8);
  const getNumberPart = (type: Intl.NumberFormatPartTypes, missing: string) =>
    numberParts.find((part) => part.type === type)?.value ?? missing;
  const dateFormat = getDateFormat(tag, {});
  const timeFormat = getDateFormat(tag, { timeStyle: 'medium' });

  return {
    dateFormat,
    dateOrder: dateFormat
      .replaceAll(/"[^"]*"/g, '')
      .replaceAll(/([dmy])\1+/g, '$1'),
    dateTimeFormat: `${dateFormat} ${timeFormat.includes('hh') ? 'hh' : 'h'}:mm`,
    decimal: getNumberPart('decimal', '.'),
    group: getNumberPart('group', ','),
    language: numberFormat.resolvedOptions().locale.split('-')[0],
    longDateFormat: getDateFormat(tag, { dateStyle: 'full' }),
    months: getNames(tag, 'month', 12),
    timeFormat,
    // The first day of September 2024 was a Sunday
    weekdays: getNames(tag, 'weekday', 7),
  };
}

function getDateFormat(
  tag: string | undefined,
  options: Intl.DateTimeFormatOptions,
): string {
  return new Intl.DateTimeFormat(tag, {
    calendar: 'gregory',
    numberingSystem: 'latn',
    timeZone: 'UTC',
    ...options,
  })
    .formatToParts(Date.UTC(2024, 1, 3, 4, 5, 6))
    .map(({ type, value }) => {
      switch (type) {
        case 'day':
          return value.replaceAll(/\d/g, 'd');
        case 'dayPeriod':
          return 'AM/PM';
        case 'hour':
          return value.replaceAll(/\d/g, 'h');
        case 'minute':
          return 'mm';
        case 'month':
          return /^\d+$/.test(value) ? value.replaceAll(/\d/g, 'm') : 'mmmm';
        case 'second':
          return 'ss';
        case 'weekday':
          return 'dddd';
        case 'year':
          return value.replaceAll(/\d/g, 'y');
        default:
          return `"${value}"`;
      }
    })
    .join('');
}

function getNames(
  tag: string | undefined,
  unit: 'month' | 'weekday',
  count: number,
): Name[] {
  return Array.from({ length: count }, (_, index) => {
    const date =
      unit === 'month'
        ? Date.UTC(2024, index, 1)
        : Date.UTC(2024, 8, index + 1);
    const getName = (length: 'long' | 'short') =>
      new Intl.DateTimeFormat(tag, {
        calendar: 'gregory',
        numberingSystem: 'latn',
        timeZone: 'UTC',
        [unit]: length,
      })
        .format(date)
        .replace(/\.$/, '');

    return { long: getName('long'), short: getName('short') };
  });
}
