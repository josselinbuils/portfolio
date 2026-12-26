import {
  COLUMNS_MAX,
  getAddress,
  parseColumnName,
  ROWS_MAX,
} from '../../formulas/addresses';
import { isSameRange } from '../../store/utils/ranges';
import { type Range } from '../../types/Workbook';

export function getRangeAddress(range: Range): string {
  const start = getAddress({ column: range.left, row: range.top });
  const end = getAddress({ column: range.right, row: range.bottom });

  return start === end ? start : `${start}:${end}`;
}

/** Whether both formulas fill the same cells, or only their own one. */
export function isSameArrayRange(
  range: Range | undefined,
  other: Range | undefined,
): boolean {
  return range && other ? isSameRange(range, other) : range === other;
}

/** Ranges separated by spaces, such as A1:B2 D4 F:F. */
export function parseRanges(text = ''): Range[] {
  return text.split(/\s+/).flatMap((address) => {
    const match =
      /^\$?([a-z]{1,3})?\$?(\d+)?(?::\$?([a-z]{1,3})?\$?(\d+)?)?$/i.exec(
        address,
      );

    if (!match || address === '') {
      return [];
    }
    const [
      ,
      startColumn,
      startRow,
      endColumn = startColumn,
      endRow = startRow,
    ] = match as (string | undefined)[];
    const columns = [startColumn, endColumn].map((name, index) =>
      name ? parseColumnName(name) : index * (COLUMNS_MAX - 1),
    );
    const rows = [startRow, endRow].map((row, index) =>
      row ? Number(row) - 1 : index * (ROWS_MAX - 1),
    );

    return [
      {
        bottom: Math.max(...rows),
        left: Math.min(...columns),
        right: Math.max(...columns),
        top: Math.min(...rows),
      },
    ];
  });
}
