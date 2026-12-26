import { getDate, getSerial } from '../../formats/helpers/dateSerial';
import { parseInput } from '../../formats/parseInput';
import { spend } from '../helpers/budget';
import { type Evaluator } from '../helpers/Evaluator';
import { fail, type Scalar, toNumber, type Value } from '../helpers/values';
import { define, each, forEachValue, type FunctionDefinitions } from './define';

const DAY_SECONDS = 86_400;
/** Number of the last day of 9999 in the system of 1900. */
const SERIAL_MAX = 2_958_465;
const WEEK = 7;
/** First day of the week, 0 for Monday, by type of WEEKNUM. */
const WEEK_STARTS = new Map([
  [1, 6],
  [2, 0],
  [11, 0],
  [12, 1],
  [13, 2],
  [14, 3],
  [15, 4],
  [16, 5],
  [17, 6],
]);

export const DATE_FUNCTIONS: FunctionDefinitions = {
  DATE: define(
    'year, month, day',
    'Date from its parts',
    each(['number', 'number', 'number'], function createDate(year, month, day) {
      return createSerial(
        Math.trunc(year) + (year < 1900 ? 1900 : 0),
        Math.trunc(month),
        Math.trunc(day),
        this.usesDates1904,
      );
    }),
  ),
  DATEDIF: define(
    'start, end, unit',
    'Time between two dates in full years Y, months M or days D, YM without the years, MD without the months, YD without the years in days',
    each(
      ['number', 'number', 'text'],
      function getDifference(start, end, unit) {
        const uses1904 = this.usesDates1904;
        const first = getParts(start, uses1904);
        const last = getParts(end, uses1904);

        if (Math.floor(start) > Math.floor(end)) {
          fail('#NUM!');
        }
        const months =
          (last.year - first.year) * 12 +
          last.month -
          first.month -
          (last.day < first.day ? 1 : 0);

        switch (unit.toUpperCase()) {
          case 'D':
            return Math.floor(end) - Math.floor(start);
          case 'M':
            return months;
          case 'MD':
            return last.day >= first.day
              ? last.day - first.day
              : Math.floor(end) -
                  createSerial(last.year, last.month - 1, first.day, uses1904);
          case 'Y':
            return Math.floor(months / 12);
          case 'YD':
            return (
              Math.floor(end) -
              createSerial(
                first.year + Math.floor(months / 12),
                first.month,
                first.day,
                uses1904,
              )
            );
          case 'YM':
            return months % 12;
          default:
            return fail('#NUM!');
        }
      },
    ),
  ),
  DATEVALUE: define(
    'text',
    'Date written in a text',
    each(['text'], function parseDate(text) {
      return Math.floor(parseDateText(text, this.usesDates1904));
    }),
  ),
  DAY: define('date', 'Day of the month', each(['number'], getPart('day'))),
  DAYS: define(
    'end, start',
    'Number of days between two dates',
    each(
      ['number', 'number'],
      (end, start) => Math.floor(end) - Math.floor(start),
    ),
  ),
  DAYS360: define(
    'start, end, [is_european]',
    'Number of days between two dates in a year of 360 days',
    each(
      ['number', 'number', 'boolean?'],
      function getDays(start, end, isEuropean) {
        return getDays360(
          getParts(start, this.usesDates1904),
          getParts(end, this.usesDates1904),
          isEuropean,
        );
      },
    ),
  ),
  EDATE: define(
    'date, months',
    'Same day some months later',
    each(['number', 'number'], function addMonths(date, count) {
      const { day, month, year } = getParts(date, this.usesDates1904);
      const nextMonth = month + Math.trunc(count);

      return createSerial(
        year,
        nextMonth,
        Math.min(day, getMonthLength(year, nextMonth)),
        this.usesDates1904,
      );
    }),
  ),
  EOMONTH: define(
    'date, months',
    'Last day of the month some months later',
    each(['number', 'number'], function getMonthEnd(date, count) {
      const { month, year } = getParts(date, this.usesDates1904);
      const nextMonth = month + Math.trunc(count);

      return createSerial(
        year,
        nextMonth,
        getMonthLength(year, nextMonth),
        this.usesDates1904,
      );
    }),
  ),
  HOUR: define(
    'time',
    'Hour of a time, from 0 to 23',
    each(['number'], (time) => Math.floor(getSeconds(time) / 3600)),
  ),
  ISOWEEKNUM: define(
    'date',
    'Number of the week, whose first one has the first Thursday of the year',
    each(['number'], function getWeek(date) {
      return getIsoWeek(date, this.usesDates1904);
    }),
  ),
  MINUTE: define(
    'time',
    'Minutes of a time',
    each(['number'], (time) => Math.floor(getSeconds(time) / 60) % 60),
  ),
  MONTH: define(
    'date',
    'Month of a date, from 1 to 12',
    each(['number'], getPart('month')),
  ),
  NETWORKDAYS: define(
    'start, end, [holidays]',
    'Number of days from Monday to Friday between two dates, both included',
    ([start, end, holidays], evaluator) => {
      const { usesDates1904 } = evaluator;
      const daysOff = getDaysOff(holidays, evaluator);

      return evaluator.lift([start, end], (first, last) => {
        const days = [first, last].map((value) =>
          Math.floor(toNumber(value, usesDates1904)),
        );
        const from = checkSerial(Math.min(...days));
        const to = checkSerial(Math.max(...days));
        const weekCount = Math.floor((to - from + 1) / WEEK);
        let count = weekCount * 5;

        for (let day = from + weekCount * WEEK; day <= to; day++) {
          count += isWeekend(day, usesDates1904) ? 0 : 1;
        }
        for (const day of daysOff) {
          count -=
            day >= from && day <= to && !isWeekend(day, usesDates1904) ? 1 : 0;
        }
        return days[0] > days[1] ? -count : count;
      });
    },
  ),
  NOW: define(
    '',
    'Current date and time',
    (_, evaluator) => getNow(evaluator),
    {
      isVolatile: true,
    },
  ),
  SECOND: define(
    'time',
    'Seconds of a time',
    each(['number'], (time) => getSeconds(time) % 60),
  ),
  TIME: define(
    'hour, minute, second',
    'Time from its parts',
    each(['number', 'number', 'number'], (hour, minute, second) => {
      const seconds =
        Math.trunc(hour) * 3600 + Math.trunc(minute) * 60 + Math.trunc(second);

      return seconds < 0
        ? fail('#NUM!')
        : (seconds % DAY_SECONDS) / DAY_SECONDS;
    }),
  ),
  TIMEVALUE: define(
    'text',
    'Time written in a text',
    each(['text'], function parseTime(text) {
      return parseDateText(text, this.usesDates1904) % 1;
    }),
  ),
  TODAY: define(
    '',
    'Current date',
    (_, evaluator) => Math.floor(getNow(evaluator)),
    { isVolatile: true },
  ),
  WEEKDAY: define(
    'date, [type]',
    'Day of the week: from 1 for Sunday, for Monday if the type is 2, or from 0 for Monday if it is 3',
    each(['number', 'number?'], function getDay(date, type = 1) {
      const day = getWeekday(date, this.usesDates1904);

      if (type === 3) {
        return day;
      }
      const start = WEEK_STARTS.get(type) ?? fail('#NUM!');

      return ((day - start + WEEK) % WEEK) + 1;
    }),
  ),
  WEEKNUM: define(
    'date, [type]',
    'Number of the week, whose first one has the first of January: from Sunday, or from Monday if the type is 2',
    each(['number', 'number?'], function getWeek(date, type = 1) {
      const uses1904 = this.usesDates1904;

      if (type === 21) {
        return getIsoWeek(date, uses1904);
      }
      const start = WEEK_STARTS.get(type) ?? fail('#NUM!');
      const firstDay = createSerial(
        getParts(date, uses1904).year,
        1,
        1,
        uses1904,
      );
      const offset = (getWeekday(firstDay, uses1904) - start + WEEK) % WEEK;

      return Math.floor((Math.floor(date) - firstDay + offset) / WEEK) + 1;
    }),
  ),
  WORKDAY: define(
    'start, days, [holidays]',
    'Date some days from Monday to Friday later',
    ([start, count, holidays], evaluator) => {
      const { usesDates1904 } = evaluator;
      const daysOff = getDaysOff(holidays, evaluator);

      return evaluator.lift([start, count], (first, dayCount) => {
        let day = checkSerial(Math.floor(toNumber(first, usesDates1904)));
        let rest = Math.trunc(toNumber(dayCount, usesDates1904));
        const step = Math.sign(rest);

        while (rest !== 0) {
          spend(1);
          day = checkSerial(day + step);

          if (!isWeekend(day, usesDates1904) && !daysOff.has(day)) {
            rest -= step;
          }
        }
        return day;
      });
    },
  ),
  YEAR: define('date', 'Year of a date', each(['number'], getPart('year'))),
  YEARFRAC: define(
    'start, end, [basis]',
    'Part of a year between two dates: 0 for months of 30 days, 1 for the real days, 2 for years of 360 days, 3 of 365, 4 for European months',
    each(
      ['number', 'number', 'number?'],
      function getYears(start, end, basis = 0) {
        const uses1904 = this.usesDates1904;
        const [from, to] = [start, end]
          .map(Math.floor)
          .sort((date, otherDate) => date - otherDate);
        const first = getParts(from, uses1904);
        const last = getParts(to, uses1904);

        switch (Math.trunc(basis)) {
          case 0:
            return (
              getDays360(
                first,
                // Two ends of February are at whole years from each other
                isFebruaryEnd(first) && isFebruaryEnd(last)
                  ? { ...last, day: 30 }
                  : last,
              ) / 360
            );
          case 1:
            return (to - from) / getYearLength(first, last);
          case 2:
            return (to - from) / 360;
          case 3:
            return (to - from) / 365;
          case 4:
            return getDays360(first, last, true) / 360;
          default:
            return fail('#NUM!');
        }
      },
    ),
  ),
};

function checkSerial(serial: number): number {
  return serial >= 0 && serial <= SERIAL_MAX ? serial : fail('#NUM!');
}

/** The month and the day may be out of the year and of the month. */
function createSerial(
  year: number,
  month: number,
  day: number,
  usesDates1904: boolean,
): number {
  const firstDay = getSerial(
    {
      day: 1,
      month: ((((month - 1) % 12) + 12) % 12) + 1,
      year: year + Math.floor((month - 1) / 12),
    },
    usesDates1904,
  );

  return firstDay === undefined
    ? fail('#NUM!')
    : checkSerial(firstDay + day - 1);
}

function getDays360(
  first: ReturnType<typeof getDate>,
  last: ReturnType<typeof getDate>,
  isEuropean = false,
): number {
  let { day } = first;
  let lastDay = last.day;

  if (isEuropean) {
    day = Math.min(day, 30);
    lastDay = Math.min(lastDay, 30);
  } else {
    if (day === 31 || isFebruaryEnd(first)) {
      day = 30;
    }
    if (lastDay === 31 && day === 30) {
      lastDay = 30;
    }
  }
  return (
    (last.year - first.year) * 360 +
    (last.month - first.month) * 30 +
    lastDay -
    day
  );
}

function getDaysOff(
  holidays: Value,
  { usesDates1904 }: Evaluator,
): Set<number> {
  const days = new Set<number>();
  const add = (value: Scalar) =>
    days.add(Math.floor(toNumber(value, usesDates1904)));

  if (holidays !== undefined) {
    forEachValue(holidays, add);
  }
  return days;
}

function getIsoWeek(date: number, usesDates1904: boolean): number {
  // The Thursday of the same week is always in the year that the week counts for
  const thursday = Math.floor(date) - getWeekday(date, usesDates1904) + 3;
  const { year } = getParts(thursday, usesDates1904);

  return (
    Math.floor((thursday - createSerial(year, 1, 1, usesDates1904)) / WEEK) + 1
  );
}

function getMonthLength(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function getNow({ usesDates1904 }: Evaluator): number {
  const now = new Date();
  const day = getSerial(
    {
      day: now.getDate(),
      month: now.getMonth() + 1,
      year: now.getFullYear(),
    },
    usesDates1904,
  );

  return (
    (day ?? fail('#NUM!')) +
    (now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds()) /
      DAY_SECONDS
  );
}

function getPart(part: 'day' | 'month' | 'year') {
  return function getDatePart(this: Evaluator, date: number): number {
    return getParts(date, this.usesDates1904)[part];
  };
}

function getParts(
  date: number,
  usesDates1904: boolean,
): ReturnType<typeof getDate> {
  return getDate(checkSerial(Math.floor(date)), usesDates1904);
}

function getSeconds(time: number): number {
  return Math.round((checkSerial(time) % 1) * DAY_SECONDS) % DAY_SECONDS;
}

/** 0 for Monday. */
function getWeekday(date: number, usesDates1904: boolean): number {
  // The first day of 1904 was a Friday
  return (checkSerial(Math.floor(date)) + (usesDates1904 ? 4 : 5)) % WEEK;
}

/** Average length of the years between two dates. */
function getYearLength(
  first: ReturnType<typeof getDate>,
  last: ReturnType<typeof getDate>,
): number {
  const isUnderOneYear =
    first.year === last.year ||
    (first.year + 1 === last.year &&
      (first.month > last.month ||
        (first.month === last.month && first.day >= last.day)));

  if (isUnderOneYear) {
    const hasLeapDay =
      first.year === last.year
        ? isLeapYear(first.year)
        : (isLeapYear(first.year) && first.month <= 2) ||
          (isLeapYear(last.year) &&
            (last.month > 2 || (last.month === 2 && last.day === 29)));

    return hasLeapDay ? 366 : 365;
  }
  let dayCount = 0;

  for (let { year } = first; year <= last.year; year++) {
    dayCount += isLeapYear(year) ? 366 : 365;
  }
  return dayCount / (last.year - first.year + 1);
}

function isFebruaryEnd({
  day,
  month,
  year,
}: ReturnType<typeof getDate>): boolean {
  return month === 2 && day === getMonthLength(year, 2);
}

function isLeapYear(year: number): boolean {
  return getMonthLength(year, 2) === 29;
}

function isWeekend(date: number, usesDates1904: boolean): boolean {
  return getWeekday(date, usesDates1904) >= 5;
}

function parseDateText(text: string, usesDates1904: boolean): number {
  const { format, value } = parseInput(text.trim(), {
    usesDates1904,
  });

  return typeof value === 'number' && format && /[dhy]/i.test(format)
    ? value
    : fail('#VALUE!');
}
