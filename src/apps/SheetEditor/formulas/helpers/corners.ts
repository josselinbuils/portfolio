import {
  COLUMNS_MAX,
  getColumnName,
  parseColumnName,
  ROWS_MAX,
} from '../addresses';

/** One side of a reference as it is written, without a row for whole columns and conversely. */
export type Corner = {
  column?: number;
  isColumnFixed: boolean;
  isRowFixed: boolean;
  row?: number;
};

const CORNER = /^(\$?)([a-z]*)(\$?)(\d*)$/i;

/**
 * Changes the one or two corners of a reference, given from the top left one to the bottom right one.
 * It stays as it was written if they are the same.
 */
export function mapCorners(
  reference: string,
  change: (corners: Corner[]) => Corner[] | undefined,
): string {
  const start = reference.lastIndexOf('!') + 1;
  const corners = orderCorners(
    reference.slice(start).split(':').map(parseCorner),
  );
  const nextCorners = change(corners);

  if (!nextCorners?.every(isInSheet)) {
    return '#REF!';
  }
  return nextCorners.every(
    ({ column, row }, index) =>
      column === corners[index].column && row === corners[index].row,
  )
    ? reference
    : reference.slice(0, start) + nextCorners.map(formatCorner).join(':');
}

function formatCorner({
  column,
  isColumnFixed,
  isRowFixed,
  row,
}: Corner): string {
  return [
    column !== undefined &&
      `${isColumnFixed ? '$' : ''}${getColumnName(column)}`,
    row !== undefined && `${isRowFixed ? '$' : ''}${row + 1}`,
  ]
    .filter(Boolean)
    .join('');
}

function isInSheet({ column = 0, row = 0 }: Corner): boolean {
  return column >= 0 && column < COLUMNS_MAX && row >= 0 && row < ROWS_MAX;
}

function orderCorners(corners: Corner[]): Corner[] {
  const byColumn = corners.toSorted(
    ({ column: first = 0 }, { column: second = 0 }) => first - second,
  );
  const byRow = corners.toSorted(
    ({ row: first = 0 }, { row: second = 0 }) => first - second,
  );

  return byColumn.map(({ column, isColumnFixed }, index) => ({
    column,
    isColumnFixed,
    isRowFixed: byRow[index].isRowFixed,
    row: byRow[index].row,
  }));
}

function parseCorner(text: string): Corner {
  const [, firstSign, letters, secondSign, digits] = CORNER.exec(text) ?? [];

  return {
    column: letters ? parseColumnName(letters) : undefined,
    isColumnFixed: letters !== '' && firstSign === '$',
    isRowFixed: (letters ? secondSign : firstSign) === '$',
    row: digits ? Number(digits) - 1 : undefined,
  };
}
