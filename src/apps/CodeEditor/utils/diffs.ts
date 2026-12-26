import { spliceString } from './spliceString';

export const DiffType = {
  Addition: 1,
  Deletion: -1,
} as const;

/** [type, start, diff] */
export type Diff = [number, number, string];

// Provide cursorBeforeDiff and cursorOffsetAfterDiff is necessary as diff
// offset may not match real cursor offset if multiple identical characters
// follow each other

export function applyDiff(code: string, [type, start, diff]: Diff): string {
  return type === DiffType.Addition
    ? spliceString(code, start, 0, diff)
    : spliceString(code, start, diff.length);
}

export function getCursorOffsetAfterDiff(
  diff: Diff,
  cursorBeforeDiff: number,
): number {
  return cursorBeforeDiff + diff[0] * diff[2].length;
}

export function getCursorOffsetBeforeDiff(
  diff: Diff,
  cursorOffsetAfterDiff: number,
): number {
  return cursorOffsetAfterDiff - diff[0] * diff[2].length;
}

/** @returns The replacement of the only part which differs, if any. */
export function getDiffs(a: string, b: string): Diff[] {
  let start = 0;
  let endA = a.length;
  let endB = b.length;

  while (start < endA && start < endB && a[start] === b[start]) {
    start++;
  }
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }

  const diffs: Diff[] = [
    [DiffType.Deletion, start, a.slice(start, endA)],
    [DiffType.Addition, start, b.slice(start, endB)],
  ];
  return diffs.filter(([, , diff]) => diff !== '');
}

export function revertDiff(code: string, [type, start, diff]: Diff): string {
  return applyDiff(code, [type * -1, start, diff]);
}
