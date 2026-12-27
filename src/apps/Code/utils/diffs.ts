import { type Selection } from '../interfaces/Selection';
import { createSelection } from './createSelection';
import { spliceString } from './spliceString';

export const DiffType = {
  Addition: 1,
  Deletion: -1,
} as const;

/** [type, start, diff] */
export type Diff = [number, number, string];

export function applyDiff(code: string, [type, start, diff]: Diff): string {
  return type === DiffType.Addition
    ? spliceString(code, start, 0, diff)
    : spliceString(code, start, diff.length);
}

/**
 * `cursorOffsetAfterDiff` is necessary as the offset of the diff may not match
 * the one of the cursor if identical characters follow each other.
 */
export function getCursorOffsetBeforeDiff(
  diff: Diff,
  cursorOffsetAfterDiff: number,
): number {
  return cursorOffsetAfterDiff - diff[0] * diff[2].length;
}

/**
 * `cursorOffset` tells where the change ends in `b`, which matters when identical
 * characters follow each other.
 *
 * @returns The replacement of the only part which differs, if any.
 */
export function getDiffs(
  a: string,
  b: string,
  cursorOffset: number = b.length,
): Diff[] {
  const codeAfterCursor = b.slice(cursorOffset);
  const endLength = a.endsWith(codeAfterCursor) ? codeAfterCursor.length : 0;
  let start = 0;
  let endA = a.length - endLength;
  let endB = b.length - endLength;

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

/** Keeps the selection on the same text once the result of getDiffs is applied. */
export function moveSelection(selection: Selection, diffs: Diff[]): Selection {
  const { end, shift, start } = getReplacement(diffs);

  return createSelection(
    selection.map((offset) => {
      if (offset <= start) {
        return offset;
      }
      return offset >= end ? offset + shift : Math.min(offset, end + shift);
    }),
  );
}

/**
 * Adapts diffs to a code that `previousDiffs` have already changed. Both come
 * from getDiffs.
 *
 * @returns Nothing when both change the same part.
 */
export function rebaseDiffs(diffs: Diff[], previousDiffs: Diff[]): Diff[] {
  const { end, start } = getReplacement(diffs);
  const previous = getReplacement(previousDiffs);

  if (end <= previous.start) {
    return diffs;
  }
  return previous.end <= start
    ? diffs.map(([type, offset, diff]) => [type, offset + previous.shift, diff])
    : [];
}

export function revertDiff(code: string, [type, start, diff]: Diff): string {
  return applyDiff(code, [type * -1, start, diff]);
}

function getReplacement(diffs: Diff[]): {
  end: number;
  shift: number;
  start: number;
} {
  const start = diffs.length > 0 ? diffs[0][1] : 0;
  const getLength = (diffType: number) =>
    diffs.find(([type]) => type === diffType)?.[2].length ?? 0;
  const deletedLength = getLength(DiffType.Deletion);

  return {
    end: start + deletedLength,
    shift: getLength(DiffType.Addition) - deletedLength,
    start,
  };
}
