import { describe, expect, it } from 'vitest';

import { getWords } from './getWords';

describe('getWords', () => {
  const createLetters = (text: string, starts: number[]) =>
    text.split('').map((letter, index) => ({
      charIndex: index,
      end: starts[index] + 5,
      start: starts[index],
      text: letter,
    }));

  it('gives the width up to the next word', () => {
    expect(
      getWords({ letters: createLetters('ab  c', [0, 5, 10, 15, 24]) }),
    ).toEqual([
      { text: 'ab  ', width: 24 },
      { text: 'c', width: 5 },
    ]);
  });

  it('follows the text written from right to left', () => {
    expect(
      getWords({ letters: createLetters('אב ג', [20, 15, 10, 3]) }),
    ).toEqual([
      { text: 'אב ', width: 17 },
      { text: 'ג', width: 5 },
    ]);
  });

  it('accepts a line without letters', () => {
    expect(getWords({ letters: [] })).toEqual([]);
  });
});
