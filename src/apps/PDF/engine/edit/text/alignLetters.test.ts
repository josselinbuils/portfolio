import { describe, expect, it } from 'vitest';

import { alignLetters } from './alignLetters';

describe('alignLetters', () => {
  /** The letters that are kept, the others being replaced by a dot. */
  const keep = (previous: string, next: string) =>
    alignLetters(Array.from(previous), Array.from(next))
      .map((index) => (index === undefined ? '.' : previous[index]))
      .join('');

  it.each([
    ['the same text', 'letters', 'letters', 'letters'],
    ['a letter typed', 'leters', 'letters', 'let.ers'],
    ['a letter removed', 'lettters', 'letters', 'letters'],
    ['two changes at once', 'one two three', 'on two threes', 'on two three.'],
    ['a new text', 'one', 'big', '...'],
    ['an empty text', 'one', '', ''],
  ])('finds what is kept for %s', (_, previous, next, expected) => {
    expect(keep(previous, next)).toBe(expected);
  });

  it('gives the place that each letter had', () => {
    expect(alignLetters(Array.from('abcd'), Array.from('axcd'))).toEqual([
      0,
      undefined,
      2,
      3,
    ]);
  });
});
