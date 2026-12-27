import { describe, expect, it } from 'vitest';

import { parsePDFValue, PDFReference, writePDFValue } from './parsePDFValue';

describe('parsePDFValue', () => {
  it('reads all the kinds of values', () => {
    const text =
      '<</A 12 0 R/B[1 -2.5 /N#20 true null]/C(a \\) << \\\\)/D<0aFF>/E<</F ()>>/G[<<>>[]]>>stream';
    const { position, value } = parsePDFValue(text);

    expect(value).toEqual(
      new Map<string, unknown>([
        ['A', new PDFReference(12)],
        ['B', ['1', '-2.5', '/N#20', 'true', 'null']],
        ['C', '(a \\) << \\\\)'],
        ['D', '<0aFF>'],
        ['E', new Map([['F', '()']])],
        ['G', [new Map(), []]],
      ]),
    );
    expect(text.slice(position)).toBe('stream');
    expect(parsePDFValue(writePDFValue(value)).value).toEqual(value);
  });

  it('does not take three numbers for a reference', () => {
    expect(parsePDFValue('[1 0 5 0 R 0]').value).toEqual([
      '1',
      '0',
      new PDFReference(5),
      '0',
    ]);
  });

  it('tells that a value is not whole', () => {
    const text = '<</A (text';
    expect(parsePDFValue(text).position).toBe(text.length);
  });
});
