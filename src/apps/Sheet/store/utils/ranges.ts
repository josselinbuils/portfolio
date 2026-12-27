import { COLUMNS_MAX, ROWS_MAX } from '../../formulas/addresses';
import { type Position, type Range } from '../../types/Workbook';

export const WHOLE_SHEET: Range = {
  bottom: ROWS_MAX - 1,
  left: 0,
  right: COLUMNS_MAX - 1,
  top: 0,
};

export function containsRange(range: Range, other: Range): boolean {
  return (
    range.left <= other.left &&
    range.right >= other.right &&
    range.top <= other.top &&
    range.bottom >= other.bottom
  );
}

export function createRange(from: Position, to: Position = from): Range {
  return {
    bottom: Math.max(from.row, to.row),
    left: Math.min(from.column, to.column),
    right: Math.max(from.column, to.column),
    top: Math.min(from.row, to.row),
  };
}

/** Smallest range around another one that does not cut any merge. */
export function expandToMerges(range: Range, merges: readonly Range[]): Range {
  const cutMerge = merges.find(
    (merge) => intersects(merge, range) && !containsRange(range, merge),
  );

  return cutMerge ? expandToMerges(joinRanges(range, cutMerge), merges) : range;
}

export function findMerge(
  merges: readonly Range[],
  position: Position,
): Range | undefined {
  return merges.find((merge) => isInRange(merge, position));
}

export function getTopLeft({ left, top }: Range): Position {
  return { column: left, row: top };
}

export function intersectRanges(range: Range, other: Range): Range | undefined {
  return intersects(range, other)
    ? {
        bottom: Math.min(range.bottom, other.bottom),
        left: Math.max(range.left, other.left),
        right: Math.min(range.right, other.right),
        top: Math.max(range.top, other.top),
      }
    : undefined;
}

export function intersects(range: Range, other: Range): boolean {
  return (
    range.left <= other.right &&
    range.right >= other.left &&
    range.top <= other.bottom &&
    range.bottom >= other.top
  );
}

export function isInRange(
  { bottom, left, right, top }: Range,
  { column, row }: Position,
): boolean {
  return column >= left && column <= right && row >= top && row <= bottom;
}

export function isSamePosition(position: Position, other: Position): boolean {
  return position.column === other.column && position.row === other.row;
}

export function isSameRange(range: Range, other: Range): boolean {
  return containsRange(range, other) && containsRange(other, range);
}

export function isSingleCell({ bottom, left, right, top }: Range): boolean {
  return left === right && top === bottom;
}

export function isWholeColumns({ bottom, top }: Range): boolean {
  return top === 0 && bottom === ROWS_MAX - 1;
}

export function isWholeRows({ left, right }: Range): boolean {
  return left === 0 && right === COLUMNS_MAX - 1;
}

export function joinRanges(range: Range, other: Range): Range {
  return {
    bottom: Math.max(range.bottom, other.bottom),
    left: Math.min(range.left, other.left),
    right: Math.max(range.right, other.right),
    top: Math.min(range.top, other.top),
  };
}

export function movePosition(
  { column, row }: Position,
  { columns, rows }: { columns: number; rows: number },
): Position {
  return { column: column + columns, row: row + rows };
}

export function moveRange(
  range: Range,
  { columns, rows }: { columns: number; rows: number },
): Range {
  return {
    bottom: range.bottom + rows,
    left: range.left + columns,
    right: range.right + columns,
    top: range.top + rows,
  };
}
