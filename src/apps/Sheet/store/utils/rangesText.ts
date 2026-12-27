import { getRangeAddress, parseRanges } from '../../file/helpers/ranges';
import { type Range } from '../../types/Workbook';
import {
  containsRange,
  isWholeColumns,
  isWholeRows,
  WHOLE_SHEET,
} from './ranges';

/** Such as A1:B10, D4, F:F. */
export function getRangesText(ranges: readonly Range[]): string {
  return ranges
    .map((range) => {
      const address = getRangeAddress(range);

      return isWholeColumns(range)
        ? address.replaceAll(/\d/g, '')
        : isWholeRows(range)
          ? address.replaceAll(/[A-Z]/g, '')
          : address;
    })
    .join(', ');
}

/** Undefined if one of the addresses is wrong. */
export function parseRangesText(text: string): Range[] | undefined {
  const addresses = text.split(/[\s,;]+/).filter(Boolean);
  const ranges = parseRanges(addresses.join(' '));

  return ranges.length > 0 &&
    ranges.length === addresses.length &&
    ranges.every((range) => containsRange(WHOLE_SHEET, range))
    ? ranges
    : undefined;
}
