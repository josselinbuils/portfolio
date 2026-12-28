import { getDate, getSerial } from '../../formats/helpers/dateSerial';
import { type ChartItem } from '../getReader';
import { type ChartAxis } from '../types';

/** Places of the categories along an axis, from 0. */
export type Slots = {
  count: number;
  /** Place of a point from its rank in its series, undefined if it has none. */
  getSlot: (index: number) => number | undefined;
  getText: (slot: number) => string;
  /** Value of the first place for a trend line: a day, or 1. */
  origin: number;
};

type DateUnit = 'days' | 'months' | 'years';

const SHORTEST_MONTH = 28;
/** More than the days of a century. */
const SLOTS_MAX = 40_000;

/** One place per category, or per day, month or year for a time axis. */
export function createSlots(
  categories: readonly ChartItem[],
  pointCount: number,
  /** Places after the last category. */
  extraCount: number,
  dateUnit: ChartAxis['dateUnit'],
  formatNumber: (value: number, item?: ChartItem) => string,
  usesDates1904: boolean,
): Slots {
  const getItemText = (item: ChartItem | undefined, slot: number): string =>
    item
      ? item.value === undefined
        ? item.text
        : formatNumber(item.value, item)
      : categories.length === 0
        ? String(slot + 1)
        : '';
  const dates = categories.flatMap(({ value }) =>
    value === undefined ? [] : [value],
  );

  if (dateUnit && dates.length > 0) {
    const unit =
      dateUnit === 'auto' ? findUnit(dates, usesDates1904) : dateUnit;
    const getRank = (date: number) => toRank(date, unit, usesDates1904);
    const ranks = dates.map(getRank);
    const first = ranks.reduce((min, rank) => Math.min(min, rank));
    const count = ranks.reduce((max, rank) => Math.max(max, rank)) - first + 1;

    if (count <= SLOTS_MAX) {
      const slots = categories.map(({ value }) =>
        value === undefined ? undefined : getRank(value) - first,
      );
      const items = new Map(
        categories.map((item, index) => [slots[index], item]),
      );

      return {
        count: count + extraCount,
        getSlot: (index) => slots.at(index),
        getText: (slot) => {
          const item = items.get(slot);

          return item
            ? getItemText(item, slot)
            : formatNumber(toDate(first + slot, unit, usesDates1904));
        },
        origin: unit === 'days' ? first : 1,
      };
    }
  }
  return {
    count: Math.max(categories.length, pointCount, 1) + extraCount,
    getSlot: (index) => index,
    getText: (slot) => getItemText(categories[slot], slot),
    origin: 1,
  };
}

function findUnit(dates: readonly number[], usesDates1904: boolean): DateUnit {
  const parts = dates.map((date) => getDate(Math.floor(date), usesDates1904));
  const [{ day, month }] = parts;
  const sortedDates = dates.toSorted((first, second) => first - second);

  // Such as the first or the last day of each month
  if (
    dates.length < 2 ||
    sortedDates.some(
      (date, index) =>
        index > 0 && date - sortedDates[index - 1] < SHORTEST_MONTH,
    ) ||
    !parts.every(
      (part) => part.day === day || Math.min(part.day, day) >= SHORTEST_MONTH,
    )
  ) {
    return 'days';
  }
  return parts.every((part) => part.month === month) ? 'years' : 'months';
}

function toDate(rank: number, unit: DateUnit, usesDates1904: boolean): number {
  if (unit === 'days') {
    return rank;
  }
  const year = unit === 'years' ? rank : Math.floor(rank / 12);
  const month = unit === 'years' ? 1 : (rank % 12) + 1;

  return getSerial({ day: 1, month, year }, usesDates1904) ?? 0;
}

function toRank(date: number, unit: DateUnit, usesDates1904: boolean): number {
  if (unit === 'days') {
    return Math.floor(date);
  }
  const { month, year } = getDate(Math.floor(date), usesDates1904);

  return unit === 'years' ? year : year * 12 + month - 1;
}
