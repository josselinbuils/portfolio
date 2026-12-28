import { describe, expect, it } from 'vitest';

import { readHeaderFooter } from '../../file/helpers/headerFooter';
import { parseXml } from '../../file/helpers/xml';
import { type HeaderFooter } from '../../types/PrintSettings';
import { getPageKind, getPageNumbers, setPageNumbers } from './pageNumbers';

describe('pageNumbers', () => {
  function read(footer: string, attributes = ''): HeaderFooter {
    return readHeaderFooter(
      parseXml(
        `<headerFooter ${attributes}><oddFooter>${footer.replaceAll('&', '&amp;')}</oddFooter></headerFooter>`,
      ),
    );
  }

  it('chooses the texts of a page', () => {
    const getKinds = (attributes: string, firstNumber = 1) =>
      [0, 1, 2, 3].map((index) =>
        getPageKind(read('', attributes), index, firstNumber + index),
      );

    expect(getKinds('')).toEqual(['odd', 'odd', 'odd', 'odd']);
    expect(getKinds('differentOddEven="1"')).toEqual([
      'odd',
      'even',
      'odd',
      'even',
    ]);
    expect(getKinds('differentFirst="1" differentOddEven="true"', 4)).toEqual([
      'first',
      'odd',
      'even',
      'odd',
    ]);
  });

  it('adds the numbers and removes them', () => {
    const settings = read('&RS&&P&C&8Tea', 'differentFirst="1"');
    const numbered = setPageNumbers(settings, true);

    expect(getPageNumbers(settings)).toBe('none');
    expect(numbered.texts).toEqual({
      firstFooter: '&CPage &P of &N',
      oddFooter: '&C&8Tea\nPage &P of &N&RS&&P',
    });
    expect(getPageNumbers(numbered)).toBe('added');
    expect(setPageNumbers(numbered, false).texts).toEqual({
      firstFooter: '',
      oddFooter: '&C&8Tea&RS&&P',
    });
  });

  it('leaves the numbers that the file has elsewhere', () => {
    expect(getPageNumbers(read('&L&P/&N'))).toBe('other');
  });
});
