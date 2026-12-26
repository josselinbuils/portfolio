import { describe, expect, it } from 'vitest';

import {
  applyDiff,
  DiffType,
  getCursorOffsetAfterDiff,
  getCursorOffsetBeforeDiff,
  getDiffs,
  revertDiff,
} from './diffs';

describe('diffs', () => {
  it('returns no diff for identical strings', () => {
    expect(getDiffs('same', 'same')).toEqual([]);
  });

  it('describes additions and deletions', () => {
    expect(getDiffs('hello', 'hello world')).toEqual([
      [DiffType.Addition, 5, ' world'],
    ]);
    expect(getDiffs('hello world', 'hello')).toEqual([
      [DiffType.Deletion, 5, ' world'],
    ]);
  });

  it('describes a replacement by a deletion and an addition', () => {
    expect(getDiffs('a(b, c);', 'a(d);')).toEqual([
      [DiffType.Deletion, 2, 'b, c'],
      [DiffType.Addition, 2, 'd'],
    ]);
    expect(getDiffs('aa', 'aaa')).toEqual([[DiffType.Addition, 2, 'a']]);
  });

  it('applies then reverts diffs', () => {
    const before = 'const a = 1;\nconsole.log(a);';
    const after = 'const b = 2;\nconsole.info(b);';
    const diffs = getDiffs(before, after);

    expect(diffs.reduce(applyDiff, before)).toBe(after);
    expect(diffs.reduceRight(revertDiff, after)).toBe(before);
  });

  it('moves the cursor according to a diff', () => {
    const addition = [DiffType.Addition, 2, 'abc'] as [number, number, string];
    const deletion = [DiffType.Deletion, 2, 'ab'] as [number, number, string];

    expect(getCursorOffsetAfterDiff(addition, 2)).toBe(5);
    expect(getCursorOffsetAfterDiff(deletion, 4)).toBe(2);
    expect(getCursorOffsetBeforeDiff(addition, 5)).toBe(2);
  });
});
