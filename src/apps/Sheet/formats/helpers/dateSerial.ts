const DAY_MS = 86_400_000;
/** Days between the first ones of the two date systems. */
const DAYS_1904 = 1462;
/** Number of the first of January 1970. */
const EPOCH = 25_569;
/** The 29th of February 1900 never existed, but Excel counts it. */
const LEAP_DAY = 60;

export type CalendarDate = { day: number; month: number; year: number };

export function getDate(serial: number, usesDates1904: boolean): CalendarDate {
  const days = getDays(serial, usesDates1904);

  if (days === 0 || days === LEAP_DAY) {
    return days
      ? { day: 29, month: 2, year: 1900 }
      : { day: 0, month: 1, year: 1900 };
  }
  const date = new Date(((days < LEAP_DAY ? days + 1 : days) - EPOCH) * DAY_MS);

  return {
    day: date.getUTCDate(),
    month: date.getUTCMonth() + 1,
    year: date.getUTCFullYear(),
  };
}

/** Number of the date in the cells, nothing if it does not exist or is too old. */
export function getSerial(
  { day, month, year }: CalendarDate,
  usesDates1904: boolean,
): number | undefined {
  const date = new Date(Date.UTC(year, month - 1, day));

  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return undefined;
  }
  const days = date.getTime() / DAY_MS + EPOCH;
  const serial = usesDates1904
    ? days - DAYS_1904
    : days - (days <= LEAP_DAY ? 1 : 0);

  return year >= 1900 && year <= 9999 && serial >= 0 ? serial : undefined;
}

/** 0 for Sunday. */
export function getWeekday(serial: number, usesDates1904: boolean): number {
  return (getDays(serial, usesDates1904) + 6) % 7;
}

function getDays(serial: number, usesDates1904: boolean): number {
  return usesDates1904 ? serial + DAYS_1904 : serial;
}
