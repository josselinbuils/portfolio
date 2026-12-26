import { getSerial } from '../../formats/helpers/dateSerial';

const DATE =
  /^(?:(\d{4})-(\d\d)-(\d\d))?T?(?:(\d\d):(\d\d)(?::(\d\d(?:\.\d+)?))?)?/;

/** Number of a date such as 2024-12-26T10:30:00. */
export function parseIsoDate(
  text: string,
  usesDates1904: boolean,
): number | undefined {
  const [match, year, month, day, hours, minutes, seconds] =
    DATE.exec(text) ?? [];

  if (!match) {
    return undefined;
  }
  const time =
    (Number(hours || 0) * 3600 +
      Number(minutes || 0) * 60 +
      Number(seconds || 0)) /
    86_400;

  if (!year) {
    return time;
  }
  const date = getSerial(
    { day: Number(day), month: Number(month), year: Number(year) },
    usesDates1904,
  );

  return date === undefined ? undefined : date + time;
}
