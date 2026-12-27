import { DATE_FORMAT, formatValue } from '../formats/formatValue';
import {
  type CalendarDate,
  getDate,
  getSerial,
} from '../formats/helpers/dateSerial';
import {
  type DateGroup,
  type DateUnit,
  type PivotDefinition,
} from '../types/PivotTable';
import { type GetValue, type Workbook } from '../types/Workbook';
import { FIRST_SAFE_DATE, getItemKey } from './helpers/items';
import { type OpenedSource, openSource, type SourceColumn } from './openSource';

/** From the finest one. */
export const DATE_UNITS = {
  days: 'Days',
  months: 'Months',
  quarters: 'Quarters',
  years: 'Years',
} as const satisfies Record<DateUnit, string>;

/** Number of the first day of the year 10000. */
const END_OF_DATES = 2_958_466;
/** Number of the last day before 2000, which has all the days that a year can have. */
const LEAP_YEAR_START = 36_525;
const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
const UNIT_COUNTS = { days: 366, months: 12, quarters: 4 };

/** Gives to a source the fields that gather its dates, after its own ones. */
export function addDateGroups(
  source: OpenedSource,
  { captions, dateGroups }: PivotDefinition,
  usesDates1904: boolean,
): OpenedSource {
  const columns = new Map(
    dateGroups.flatMap((group) => {
      const dates = source.readColumn(group.column);

      return dates && hasOnlyDates(dates)
        ? [
            [
              group.name,
              createGroupColumn(dates, group, captions.blank, usesDates1904),
            ] as const,
          ]
        : [];
    }),
  );

  return {
    ...source,
    names: [...new Set([...source.names, ...columns.keys()])],
    readColumn: (name) => columns.get(name) ?? source.readColumn(name),
  };
}

export function getGroupRefusal(column: string): string {
  return `“${column}” cannot be grouped, as some of its cells are not dates.`;
}

/** For dates, the end is the next day when there is no time, as in Excel. */
export function getSpan(numbers: readonly number[]): {
  end: number;
  last: number;
  start: number;
} {
  const last = numbers.reduce(
    (first, second) => Math.max(first, second),
    -Infinity,
  );

  return {
    end: last + (numbers.every(Number.isInteger) ? 1 : 0),
    last,
    start: numbers.reduce((first, second) => Math.min(first, second), Infinity),
  };
}

/** Whether its dates can be gathered: only empty cells are allowed among them. */
export function hasOnlyDates({ isDate, items }: SourceColumn): boolean {
  return (
    isDate &&
    items
      .values()
      .every(
        (value) =>
          value === undefined ||
          (typeof value === 'number' &&
            value >= FIRST_SAFE_DATE &&
            value < END_OF_DATES),
      )
  );
}

/** Whether a field of the table is not a column of its source. */
export function isAddedGroup({ column, name }: DateGroup): boolean {
  return name !== column;
}

/** Values of a group: 0 for what is before its dates, its own ones, then one for what is after. */
export function listGroupNumbers(first: number, count: number): number[] {
  return Array.from({ length: count }, (_, index) =>
    index === 0 ? 0 : first + index - 1,
  );
}

/** @throws when it cannot make a pivot table. */
export function openPivotSource(
  workbook: Workbook,
  definition: PivotDefinition,
  getValue: GetValue,
): OpenedSource {
  return addDateGroups(
    openSource(workbook, definition.source, getValue),
    definition,
    workbook.usesDates1904,
  );
}

/** Excel puts the empty cells before the first date. */
function createGroupColumn(
  dates: SourceColumn,
  { labels: ownLabels, name, unit }: DateGroup,
  blankCaption: string,
  usesDates1904: boolean,
): SourceColumn {
  const values = [...dates.items.values()];
  const { end, last, start } = getSpan(
    values.filter((value) => typeof value === 'number'),
  );
  const [firstNumber, lastNumber] =
    unit === 'years'
      ? [start, last].map((date) => getDate(date, usesDates1904).year)
      : [1, UNIT_COUNTS[unit]];
  const numbers = listGroupNumbers(firstNumber, lastNumber - firstNumber + 3);
  const getDateText = (date: number): string =>
    formatValue(date, DATE_FORMAT, { usesDates1904 }).text;
  const labels = numbers.map(
    (number, index) => ownLabels?.[index - 1] ?? getLabel(unit, number),
  );
  labels[0] =
    name === dates.name && values.includes(undefined)
      ? blankCaption
      : `<${getDateText(start)}`;
  labels[labels.length - 1] = `>${getDateText(end)}`;

  const groupKeys = new Map(
    [...dates.items].map(([key, value]) => [
      key,
      getItemKey(
        typeof value === 'number'
          ? getNumber(unit, getDate(value, usesDates1904))
          : 0,
      ),
    ]),
  );

  return {
    ...dates,
    group: {
      dates,
      end,
      labels: new Map(
        numbers.map((number, index) => [getItemKey(number), labels[index]]),
      ),
      start,
      unit,
    },
    items: new Map(numbers.map((number) => [getItemKey(number), number])),
    keys: dates.keys.map((key) => groupKeys.get(key) ?? key),
    name,
  };
}

/** The same ones as Excel. */
function getLabel(unit: DateUnit, number: number): string {
  switch (unit) {
    case 'days': {
      const { day, month } = getDate(LEAP_YEAR_START + number, false);
      return `${day}-${MONTHS[month - 1]}`;
    }
    case 'months':
      return MONTHS[number - 1];
    case 'quarters':
      return `Qtr${number}`;
    default:
      return String(number);
  }
}

/** From 1, unless it is a year. */
function getNumber(unit: DateUnit, { day, month, year }: CalendarDate): number {
  switch (unit) {
    case 'days':
      return (
        (getSerial({ day, month, year: 2000 }, false) ?? 0) - LEAP_YEAR_START
      );
    case 'months':
      return month;
    case 'quarters':
      return Math.ceil(month / 3);
    default:
      return year;
  }
}
