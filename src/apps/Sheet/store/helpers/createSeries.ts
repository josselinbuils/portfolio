import { getDate, getSerial } from '../../formats/helpers/dateSerial';
import { type CellValue } from '../../types/Workbook';
import { isDateFormat, isTimeFormat } from '../utils/isDateFormat';

const LANGUAGES = [undefined, 'en'];
/** A Sunday. */
const FIRST_DAY = Date.UTC(2024, 8, 1);
const NUMBERED_TEXT = /^(.*?)(\d{1,15})$/s;

/**
 * Finds how some values go on, as Excel does. Returns the value at an index
 * after or before them, or undefined when they are only repeated.
 */
export function createSeries(
  values: readonly (CellValue | undefined)[],
  { format, usesDates1904 }: { format: string; usesDates1904: boolean },
): ((index: number) => CellValue) | undefined {
  if (values.every((value) => typeof value === 'number')) {
    const areDates = isDateFormat(format);

    if (values.length === 1 && !areDates) {
      return;
    }
    const getNumber = createLine(values, isTimeFormat(format) ? 1 / 24 : 1);
    const getMonth = areDates ? createMonths(values, usesDates1904) : undefined;

    return (index) =>
      getMonth?.(index) ?? Number(getNumber(index).toPrecision(15));
  }
  if (!values.every((value) => typeof value === 'string')) {
    return;
  }
  const names = getNameLists().find((list) =>
    values.every((value) => findName(list, value) >= 0),
  );

  if (names) {
    const getIndex = createLine(values.map((value) => findName(names, value)));

    return (index) => {
      const nameIndex = Math.round(getIndex(index)) % names.length;

      return names[(nameIndex + names.length) % names.length];
    };
  }
  const matches = values.map((value) => NUMBERED_TEXT.exec(value));
  const [, prefix, digits] = NUMBERED_TEXT.exec(values[0]) ?? [];

  if (!digits || !matches.every((match) => match?.[1] === prefix)) {
    return;
  }
  const getNumber = createLine(matches.map((match) => Number(match?.[2])));

  return (index) =>
    prefix +
    String(Math.abs(Math.round(getNumber(index)))).padStart(
      digits.startsWith('0') ? digits.length : 0,
      '0',
    );
}

/** The line that is the closest to some numbers, with a given step for a single one. */
function createLine(
  numbers: readonly number[],
  singleStep = 1,
): (index: number) => number {
  const { length } = numbers;
  const step = length > 1 ? numbers[1] - numbers[0] : singleStep;

  if (
    numbers.every(
      (number, index) =>
        Math.abs(numbers[0] + step * index - number) <=
        Math.abs(number) * 1e-12,
    )
  ) {
    return (index) => numbers[0] + step * index;
  }
  const middle = (length - 1) / 2;
  const average = numbers.reduce((sum, number) => sum + number, 0) / length;
  const slope =
    numbers.reduce(
      (sum, number, index) => sum + (index - middle) * (number - average),
      0,
    ) / numbers.reduce((sum, _, index) => sum + (index - middle) ** 2, 0);

  return (index) => average + slope * (index - middle);
}

/** Dates at whole months or years from each other, on the same day or at the end of the months. */
function createMonths(
  serials: readonly number[],
  usesDates1904: boolean,
): ((index: number) => number | undefined) | undefined {
  const dates = serials.map((serial) => getDate(serial, usesDates1904));
  const months = dates.map(({ month, year }) => year * 12 + month - 1);
  const [{ day }] = dates;
  const step = months.length > 1 ? months[1] - months[0] : 0;
  const isSameDay = dates.every((date) => date.day === day);

  if (
    step === 0 ||
    !serials.every(Number.isInteger) ||
    !months.every((month, index) => month === months[0] + step * index) ||
    !(
      isSameDay ||
      dates.every((date) => date.day === getMonthLength(date.year, date.month))
    )
  ) {
    return;
  }
  return (index) => {
    const month = months[0] + step * index;
    const date = { month: (month % 12) + 1, year: Math.floor(month / 12) };
    const length = getMonthLength(date.year, date.month);

    return getSerial(
      { ...date, day: isSameDay ? Math.min(day, length) : length },
      usesDates1904,
    );
  };
}

function findName(names: readonly string[], name: string): number {
  return names.findIndex((other) => other.toLowerCase() === name.toLowerCase());
}

function getMonthLength(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Days and months, in the language of the visitor and in English. */
function getNameLists(): string[][] {
  return LANGUAGES.flatMap((language) =>
    (['short', 'long'] as const).flatMap((length) => {
      const dayFormat = new Intl.DateTimeFormat(language, {
        timeZone: 'UTC',
        weekday: length,
      });
      const monthFormat = new Intl.DateTimeFormat(language, {
        month: length,
        timeZone: 'UTC',
      });

      return [
        Array.from({ length: 7 }, (_, index) =>
          dayFormat.format(FIRST_DAY + index * 86_400_000),
        ),
        Array.from({ length: 12 }, (_, index) =>
          monthFormat.format(Date.UTC(2024, index, 1)),
        ),
      ];
    }),
  );
}
