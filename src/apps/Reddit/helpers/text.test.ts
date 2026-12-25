import { describe, expect, it } from 'vitest';

import { toScreenText, wrapText } from './text';

describe('text', () => {
  it.each([
    ['“It’s” – fine…', '"It’s" - fine...'],
    ['Ça coûte 3 €', 'Ca coûte 3 EUR'],
    ['Ñandú', 'Nandu'],
    ['Cute 🐶 dog', 'Cute dog'],
    ['Привет', '??????'],
  ])('writes %j with the font', (text, expected) => {
    expect(toScreenText(text)).toBe(expected);
  });

  it('wraps the words, the long ones and the paragraphs', () => {
    expect(wrapText('one two three\nabcdefghijk\n\nend', 8)).toEqual([
      'one two',
      'three',
      'abcdefgh',
      'ijk',
      '',
      'end',
    ]);
  });
});
