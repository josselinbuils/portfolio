import { getRank } from '../../formulas/helpers/values';
import { type CellValue } from '../../types/Workbook';

const collator = new Intl.Collator(undefined, { sensitivity: 'accent' });

/** The numbers go first, then the texts, the booleans, the errors and the empty cells. */
export function compareValues(
  first: CellValue | undefined,
  second: CellValue | undefined,
): number {
  return (
    getRank(first) - getRank(second) ||
    (typeof first === 'string' && typeof second === 'string'
      ? collator.compare(first, second)
      : Number(first) - Number(second) || 0)
  );
}
