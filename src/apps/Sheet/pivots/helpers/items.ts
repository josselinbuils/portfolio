import { compare } from '../../formulas/helpers/values';
import { type PivotField } from '../../types/PivotTable';
import { type CellValue } from '../../types/Workbook';

/** Values of a column of the source by their keys, each one as it is written first. */
export type PivotItems = ReadonlyMap<string, CellValue | undefined>;

const DAY_SECONDS = 86_400;
/** Before the first of March 1900, a day that never existed moves the dates. */
export const FIRST_SAFE_DATE = 61;

/** The values that have the same key are the same item: the case of the texts does not count. */
export function getItemKey(value: CellValue | undefined): string {
  switch (typeof value) {
    case 'boolean':
      return `b${value}`;
    case 'number':
      return `n${value}`;
    case 'object':
      return `e${value.error}`;
    case 'string':
      return `s${value.toLowerCase()}`;
    default:
      return 'm';
  }
}

/** The values of a field that are kept, or nothing if they all are. */
export function getShownKeys(
  { shown }: PivotField,
  items: PivotItems,
): ReadonlySet<string> | undefined {
  const keys = shown?.filter((key) => items.has(key));

  return keys?.length ? new Set(keys) : undefined;
}

/** The files write the dates to the second. */
export function roundDate(date: number): number {
  return Math.round(date * DAY_SECONDS) / DAY_SECONDS;
}

/** The empty cells go last, and the new values after the ones that have an order. */
export function sortKeys(
  keys: Iterable<string>,
  items: PivotItems,
  { isDescending, order }: Pick<PivotField, 'isDescending' | 'order'>,
): string[] {
  const ranks = new Map(order?.map((key, index) => [key, index]));
  const getRank = (key: string): number => ranks.get(key) ?? ranks.size;

  return [...keys].sort((first, second) => {
    const [value, other] = [items.get(first), items.get(second)];

    return (
      getRank(first) - getRank(second) ||
      (value === undefined || other === undefined
        ? Number(value === undefined) - Number(other === undefined)
        : compare(value, other) * (isDescending ? -1 : 1))
    );
  });
}
