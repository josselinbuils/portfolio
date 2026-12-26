import { describe, expect, it } from 'vitest';

import {
  applyDiff,
  DiffType,
  getCursorOffsetBeforeDiff,
  getDiffs,
  moveSelection,
  rebaseDiffs,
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

  it('finds the change among identical characters with the cursor', () => {
    expect(getDiffs('a\n\n\nb', 'a\n\n\n\nb', 2)).toEqual([
      [DiffType.Addition, 1, '\n'],
    ]);
    expect(getDiffs('aaaa', 'aaa', 1)).toEqual([[DiffType.Deletion, 1, 'a']]);
    // The cursor is not at the end of the change
    expect(getDiffs('ab', 'abc', 0)).toEqual([[DiffType.Addition, 2, 'c']]);
  });

  it('keeps a selection on its text', () => {
    const diffs = getDiffs('one two three', 'one 2 three');

    expect(moveSelection([0, 4], diffs)).toEqual([0, 4]);
    expect(moveSelection([8, 13], diffs)).toEqual([6, 11]);
    expect(moveSelection([5, 7], diffs)).toEqual([5, 5]);
    expect(moveSelection([2, 2], getDiffs('ab', 'abc'))).toEqual([2, 2]);
  });

  it('adapts diffs to a code changed by others', () => {
    const base = 'one two three';
    const merge = (mine: string, theirs: string) =>
      rebaseDiffs(getDiffs(base, mine), getDiffs(base, theirs)).reduce(
        applyDiff,
        theirs,
      );

    expect(merge('one two 3', '1 two three')).toBe('1 two 3');
    expect(merge('1 two three', 'one two 3')).toBe('1 two 3');
    expect(merge('one two threeA', 'one two threeB')).toBe('one two threeAB');
    expect(merge('one three', 'one 2 three')).toBe('one 2 three');
    expect(merge(base, 'two')).toBe('two');
  });

  it('applies then reverts diffs', () => {
    const before = 'const a = 1;\nconsole.log(a);';
    const after = 'const b = 2;\nconsole.info(b);';
    const diffs = getDiffs(before, after);

    expect(diffs.reduce(applyDiff, before)).toBe(after);
    expect(diffs.reduceRight(revertDiff, after)).toBe(before);
  });

  it('moves the cursor according to a diff', () => {
    expect(getCursorOffsetBeforeDiff([DiffType.Addition, 2, 'abc'], 5)).toBe(2);
  });
});
