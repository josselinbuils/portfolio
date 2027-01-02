import { type Charge, type Entry, type Kind, type Sender } from '../interfaces';

export type Filters = {
  kinds: Kind[];
  onlyProblems: boolean;
  period: Period;
  search: string;
  sender: 'all' | Sender;
};

export type Period = '7-days' | '24-hours' | 'all' | 'today';

const HOUR_MS = 60 * 60 * 1000;
/** What comes just before a charge and just after it tells why it stopped. */
export const MARGIN_MS = 5 * 60 * 1000;

/** The kinds come apart, to count what each of them would show. */
export function filterEntries(
  entries: Entry[],
  { onlyProblems, period, search, sender }: Omit<Filters, 'kinds'>,
  charge: Charge | undefined,
  now: number,
): Entry[] {
  const [start, end] = charge
    ? getChargeSpan(charge, now)
    : [getPeriodStart(period, now), Infinity];
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);

  return entries.filter(
    (entry) =>
      entry.time >= start &&
      entry.time <= end &&
      (sender === 'all' || entry.from === sender) &&
      (!onlyProblems || entry.level !== 'info') &&
      (words.length === 0 || hasWords(entry, words)),
  );
}

export function getChargeSpan(
  { end, start }: Charge,
  now: number,
): [start: number, end: number] {
  return [
    start - MARGIN_MS,
    end === undefined ? Math.max(now, start) : end + MARGIN_MS,
  ];
}

function getPeriodStart(period: Period, now: number): number {
  switch (period) {
    case '7-days':
      return now - 7 * 24 * HOUR_MS;
    case '24-hours':
      return now - 24 * HOUR_MS;
    case 'all':
      return -Infinity;
    case 'today':
      return new Date(now).setHours(0, 0, 0, 0);
  }
}

/** Also looks in the content of the messages. */
function hasWords({ detail, records, title }: Entry, words: string[]): boolean {
  const text = `${title} ${detail} ${JSON.stringify(records)}`.toLowerCase();
  return words.every((word) => text.includes(word));
}
