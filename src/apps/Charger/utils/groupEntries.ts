import { type Charge, type Entry } from '../interfaces';
import { formatShortDay } from './format';

export type EntryGroup = {
  /** Undefined for what happened apart from the charges. */
  charge?: Charge;
  /** The same ones in a row are together, the last one first. */
  rows: Entry[][];
  time: number;
};

/** What the charger says just after the end still tells about it. */
const AFTER_MS = 60 * 1000;
/** What comes just before a charge and just after it tells why it started and stopped. */
const MARGIN_MS = 5 * 60 * 1000;

/** By charge, and by day between them. The entries and the charges come with the last one first. */
export function groupEntries(
  entries: Entry[],
  charges: Charge[],
): EntryGroup[] {
  const groups: EntryGroup[] = [];

  for (const entry of entries) {
    const charge = findCharge(charges, entry.time);
    const lastGroup = groups.at(-1);

    if (
      lastGroup &&
      lastGroup.charge === charge &&
      (charge || formatShortDay(lastGroup.time) === formatShortDay(entry.time))
    ) {
      const lastRow = lastGroup.rows[lastGroup.rows.length - 1];

      if (isSame(lastRow[0], entry)) {
        lastRow.push(entry);
      } else {
        lastGroup.rows.push([entry]);
      }
    } else {
      groups.push({ charge, rows: [[entry]], time: entry.time });
    }
  }
  return groups;
}

/** Between two close charges, what does not follow the end of the first one goes with the second one. */
function findCharge(charges: Charge[], time: number): Charge | undefined {
  const find = (before: number, after: number) =>
    charges.find(
      ({ end = Infinity, start }) =>
        time >= start - before && time <= end + after,
    );
  return find(0, AFTER_MS) ?? find(MARGIN_MS, MARGIN_MS);
}

/** The readings and the visits never end, whatever they say. */
function isSame(a: Entry, b: Entry): boolean {
  return (
    a.from === b.from &&
    a.title === b.title &&
    a.level === b.level &&
    (a.detail === b.detail || a.kind === 'reading' || a.kind === 'visit')
  );
}
