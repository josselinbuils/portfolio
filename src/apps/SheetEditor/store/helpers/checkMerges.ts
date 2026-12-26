import { type Range, type Workbook } from '../../types/Workbook';
import { intersects } from '../utils/ranges';

/** @throws when some merged cells would be in a table. */
export function checkMerges(
  { tables }: Workbook,
  sheetId: string,
  merges: readonly Range[],
): void {
  if (
    tables.some(
      (table) =>
        table.sheetId === sheetId &&
        merges.some((merge) => intersects(table.range, merge)),
    )
  ) {
    throw new Error('The cells of a table cannot be merged.');
  }
}
