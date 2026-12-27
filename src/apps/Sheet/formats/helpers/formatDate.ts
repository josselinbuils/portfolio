import { getDate, getWeekday } from './dateSerial';
import { getLocale, type Locale } from './getLocale';
import { type FormatSection, type FormatToken } from './parseFormat';

/** What Excel shows for a date that does not exist, whatever the width. */
const INVALID_DATE = '########';
/** Number of the first day of the year 10000. */
const MAX_DAYS = 2_958_466;

export function formatDate(
  value: number,
  { locale: tag, tokens }: FormatSection,
  visitorLocale: Locale,
  usesDates1904: boolean,
): string {
  const { months, weekdays } = tag ? getLocale(tag) : visitorLocale;
  const elapsedUnits = tokens
    .filter(({ type }) => type === 'elapsed')
    .map(({ text }) => text[0]);

  if (
    Math.abs(value) >= MAX_DAYS ||
    (value < 0 && !usesDates1904 && !elapsedUnits.length)
  ) {
    return INVALID_DATE;
  }
  const precision = Math.max(
    0,
    ...tokens.map(({ text, type }) => (type === 'fraction' ? text.length : 0)),
  );
  const total = Math.round(Math.abs(value) * 86_400 * 10 ** precision);
  const seconds = Math.floor(total / 10 ** precision);
  const fraction = String(total % 10 ** precision).padStart(precision, '0');
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const { day, month, year } = getDate(days, usesDates1904);
  const hasMeridiem = tokens.some(({ type }) => type === 'meridiem');
  const isMorning = hours % 24 < 12;

  const getHours = () => {
    if (elapsedUnits.includes('h')) {
      return hours;
    }
    return hasMeridiem ? hours % 12 || 12 : hours % 24;
  };

  const formatToken = ({ text, type }: FormatToken): string => {
    const pad = (part: number) =>
      String(part).padStart(
        type === 'elapsed' ? text.length : Math.min(text.length, 2),
        '0',
      );

    if (type === 'fraction') {
      return visitorLocale.decimal + fraction.slice(0, text.length);
    }
    if (type === 'meridiem') {
      // Either A/P, whose case is kept, or AM/PM
      const [morning, afternoon] = (
        text.length > 3 ? text.toUpperCase() : text
      ).split('/');

      return isMorning ? morning : afternoon;
    }
    if (type === 'minute' || (type === 'elapsed' && text.startsWith('m'))) {
      return pad(elapsedUnits.includes('m') ? minutes : minutes % 60);
    }
    if (type !== 'date' && type !== 'elapsed') {
      return text;
    }

    switch (text[0]) {
      case 'd':
        if (text.length > 2) {
          const { long, short } = weekdays[getWeekday(days, usesDates1904)];

          return text.length === 3 ? short : long;
        }
        return pad(day);
      case 'h':
        return pad(getHours());
      case 'm':
        if (text.length > 2) {
          const { long, short } = months[month - 1];

          if (text.length === 5) {
            return long[0];
          }
          return text.length === 3 ? short : long;
        }
        return pad(month);
      case 's':
        return pad(elapsedUnits.includes('s') ? seconds : seconds % 60);
      default:
        return text.length > 2
          ? String(year)
          : String(year % 100).padStart(2, '0');
    }
  };

  return (value < 0 ? '-' : '') + tokens.map(formatToken).join('');
}
