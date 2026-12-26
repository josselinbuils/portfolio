import { describe, expect, it } from 'vitest';

import { getLocale } from '../../../formats/helpers/getLocale';
import { readTextFormat } from './readTextFormat';

describe('readTextFormat', () => {
  it.each([
    ['fr-FR', 'jj/mm/aaaa', 'dd/mm/yyyy'],
    ['fr-FR', 'dd/mm/yyyy', 'dd/mm/yyyy'],
    ['fr-FR', '0,00', '0.00'],
    ['fr-FR', '# ##0,00 "j,a"', '#,##0.00 "j,a"'],
    ['fr-FR', '#,##0.00', '#,##0.00'],
    ['fr-FR', '0.0', '0.0'],
    ['de-DE', '#.##0,00', '#,##0.00'],
    ['de-DE', 'TT.MM.JJJJ', 'dd.MM.yyyy'],
    ['en-US', '#,##0.00', '#,##0.00'],
  ])('reads in %s %s as %s', (locale, format, expected) => {
    expect(readTextFormat(format, getLocale(locale))).toBe(expected);
  });
});
