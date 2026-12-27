import { describe, expect, it } from 'vitest';

import { tokenizeFormula } from './tokenizeFormula';

describe('tokenizeFormula', () => {
  it('gives the type of each part', () => {
    expect(
      tokenizeFormula(
        `SUM('My ''sheet'''!$A$1:B2, Table1[[#All],[a b]])&"x""y"<>#N/A+Total*1.5e3%`,
      ).map(({ text, type }) => [type, text]),
    ).toEqual([
      ['function', 'SUM'],
      ['bracket', '('],
      ['reference', "'My ''sheet'''!$A$1:B2"],
      ['separator', ','],
      ['table', 'Table1[[#All],[a b]]'],
      ['bracket', ')'],
      ['operator', '&'],
      ['string', '"x""y"'],
      ['operator', '<>'],
      ['error', '#N/A'],
      ['operator', '+'],
      ['name', 'Total'],
      ['operator', '*'],
      ['number', '1.5e3'],
      ['operator', '%'],
    ]);
  });

  it('gives the cells and the position of a reference', () => {
    expect(tokenizeFormula(`1+'My ''sheet'''!$C$2:B5`).at(-1)).toMatchObject({
      end: 24,
      range: { bottom: 4, left: 1, right: 2, top: 1 },
      sheetName: "My 'sheet'",
      start: 2,
    });
  });

  it('accepts what is still being typed', () => {
    expect(tokenizeFormula('IF("a').map(({ text }) => text)).toEqual([
      'IF',
      '(',
      '"a',
    ]);
  });
});
