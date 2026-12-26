import { describe, expect, it } from 'vitest';

import { parseCsv, writeCsv } from './csv';

describe('csv', () => {
  it('reads quotes, line breaks and empty cells', () => {
    expect(parseCsv('a,"b ""c"", d",\r\n"1\n2",,3\n')).toEqual([
      ['a', 'b "c", d', ''],
      ['1\n2', '', '3'],
    ]);
  });

  it('finds the separator', () => {
    expect(parseCsv('\ufeffname;price\ntea;1,5\ncake;2,5')).toEqual([
      ['name', 'price'],
      ['tea', '1,5'],
      ['cake', '2,5'],
    ]);
    expect(parseCsv('sep=|\na,b|c')).toEqual([['a,b', 'c']]);
    expect(parseCsv('a\tb\n"1\t2"\t3')).toEqual([
      ['a', 'b'],
      ['1\t2', '3'],
    ]);
  });

  it('keeps the empty lines and the last empty cell', () => {
    expect(parseCsv('a\n\nb,')).toEqual([['a'], [''], ['b', '']]);
    expect(parseCsv('')).toEqual([]);
  });

  it('writes what it reads', () => {
    const rows = [
      ['a', 'b "c"', ' d'],
      ['1\n2', 'é, è', ''],
    ];

    expect(parseCsv(writeCsv(rows))).toEqual(rows);
    expect(writeCsv([['1,5', 'a;b']], ';')).toBe('\ufeff1,5;"a;b"\r\n');
  });
});
