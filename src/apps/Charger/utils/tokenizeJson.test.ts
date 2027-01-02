import { describe, expect, it } from 'vitest';

import { tokenizeJson } from './tokenizeJson';

describe('tokenizeJson', () => {
  it('tells the keys from the values', () => {
    const tokens = tokenizeJson([2, { a: '1', b: -2.5, c: true, d: null }]);

    expect(
      tokens
        .filter(
          ({ type }) => type && !['operator', 'punctuation'].includes(type),
        )
        .map(({ text, type }) => [type, text]),
    ).toEqual([
      ['number', '2'],
      ['property', '"a"'],
      ['string', '"1"'],
      ['property', '"b"'],
      ['number', '-2.5'],
      ['property', '"c"'],
      ['boolean', 'true'],
      ['property', '"d"'],
      ['null', 'null'],
    ]);
  });

  it('keeps all of the text', () => {
    const value = { 'a "b"': '<b>{"c": [1]} // \\ é\n', list: [], text: '' };
    const tokens = tokenizeJson(value);

    expect(tokens.map(({ text }) => text).join('')).toBe(
      JSON.stringify(value, undefined, 2),
    );
  });
});
