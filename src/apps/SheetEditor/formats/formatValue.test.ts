import { describe, expect, it } from 'vitest';

import { type CellValue } from '../types/Workbook';
import { formatValue } from './formatValue';

describe('formatValue', () => {
  // Thursday 26 December 2024, 14:35:07.6
  const DATE = 45_652 + (14 * 3600 + 35 * 60 + 7.6) / 86_400;

  function format(value: CellValue, code: string, locale = 'en-US'): string {
    return formatValue(value, code, { locale, usesDates1904: false }).text;
  }

  it.each([
    [0, '0'],
    [-1234.5, '-1234.5'],
    [0.1 + 0.2, '0.3'],
    [1 / 3, '0.333333333'],
    [12_345_678_901, '12345678901'],
    [123_456_789_012, '1.23457E+11'],
    [99_999_999_999.9, '1E+11'],
    [0.000_012_345, '0.000012345'],
    [0.000_012_345_678_9, '1.23457E-05'],
    ['text', 'text'],
    [true, 'TRUE'],
    [{ error: '#N/A' }, '#N/A'],
  ])('shows %j with the General format', (value, text) => {
    expect(format(value, 'General')).toBe(text);
  });

  it('rounds the numbers with the General format to the room that they have', () => {
    const fit = (value: number, maxLength: number) =>
      formatValue(value, 'General', {
        locale: 'en-US',
        maxLength,
        usesDates1904: false,
      }).text;

    expect(fit(1 / 3, 8)).toBe('0.333333');
    expect(fit(-1 / 3, 8)).toBe('-0.33333');
    expect(fit(1234.5678, 6)).toBe('1234.6');
    expect(fit(123_456_789, 8)).toBe('1.23E+08');
    expect(fit(1234, 3)).toBe('1E+03');
  });

  it.each([
    [1234.5, '#,##0.00', '1,234.50'],
    [1.005, '0.00', '1.01'],
    [-0.001, '0.00', '0.00'],
    [0, '#', ''],
    [0.5, '#.##', '.5'],
    [1_234_567, '0.0,,"M"', '1.2M'],
    [0.035, '0%', '4%'],
    [0, '0.0%', '0.0%'],
    [5_551_234, '000-0000', '555-1234'],
    [12_345, '0.00E+00', '1.23E+04'],
    [9.999, '0.00E+00', '1.00E+01'],
    [123_456_789, '##0.0E+0', '123.5E+6'],
    [-5, '0;(0)', '(5)'],
    [0, '0;-0;"none"', 'none'],
    [0, '0;-0;', ''],
    [-5, '[<10]0" low";0', '-5 low'],
    [150, '[>100]"high";[>50]"medium";"low"', 'high'],
    [75, '[>100]"high";[>50]"medium";"low"', 'medium'],
    [5, '[>100]"high";[>50]"medium";"low"', 'low'],
    [5, '@', '5'],
    ['a', '0.00', 'a'],
    ['a', '0;-0;0;"<"@">"', '<a>'],
    ['a', ';;;', ''],
    [5, ';;;', ''],
    [
      1234.5,
      '_($* #,##0.00_);_($* (#,##0.00);_($* "-"??_);_(@_)',
      ' $ 1,234.50 ',
    ],
    [
      -1234.5,
      '_($* #,##0.00_);_($* (#,##0.00);_($* "-"??_);_(@_)',
      ' $ (1,234.50)',
    ],
    [0, '_($* #,##0.00_);_($* (#,##0.00);_($* "-"??_);_(@_)', ' $ -   '],
    [1234.5, '#,##0.00 [$€-407]', '1,234.50 €'],
  ])('shows %j with %s', (value, code, text) => {
    expect(format(value, code)).toBe(text);
  });

  it.each([
    [0.5, '# ?/?', ' 1/2'],
    [1.25, '# ??/??', '1  1/4 '],
    [3, '# ?/?', '3    '],
    [2.999, '# ?/?', '3    '],
    [Math.PI, '# ???/???', '3  16/113'],
    [1.5, '# ?/8', '1 4/8'],
    [1.3, '# ??/100', '1 30/100'],
    [-1.5, '?/?', '-3/2'],
  ])('shows %j as a fraction with %s', (value, code, text) => {
    expect(format(value, code)).toBe(text);
  });

  it.each([
    [DATE, 'yyyy-mm-dd hh:mm:ss', '2024-12-26 14:35:08'],
    [DATE, 'dddd d mmmm yy', 'Thursday 26 December 24'],
    [DATE, 'ddd mmm mmmmm', 'Thu Dec D'],
    [DATE, 'h:mm AM/PM', '2:35 PM'],
    [DATE, 'mm:ss.0', '35:07.6'],
    [DATE, 'm/d/yy h:mm', '12/26/2024 14:35'],
    [DATE, 'mm-dd-yy', '12/26/2024'],
    [DATE, '[$-F800]dddd, mmmm dd, yyyy', 'Thursday, December 26, 2024'],
    [DATE, '[$-40C]d mmmm', '26 décembre'],
    [1.5, '[h]:mm:ss', '36:00:00'],
    [0, 'h:mm AM/PM', '12:00 AM'],
    [0, 'yyyy-mm-dd', '1900-01-00'],
    [1, 'dddd yyyy-mm-dd', 'Sunday 1900-01-01'],
    [60, 'yyyy-mm-dd', '1900-02-29'],
    [61, 'yyyy-mm-dd', '1900-03-01'],
    [-1, 'yyyy-mm-dd', '########'],
    [3_000_000, 'yyyy-mm-dd', '########'],
  ])('shows %j as a date with %s', (value, code, text) => {
    expect(format(value, code)).toBe(text);
  });

  it('counts the days from 1904', () => {
    const show = (value: number, code: string) =>
      formatValue(value, code, { locale: 'en-US', usesDates1904: true }).text;

    expect(show(0, 'yyyy-mm-dd')).toBe('1904-01-01');
    expect(show(45_652 - 1462, 'dddd yyyy-mm-dd')).toBe('Thursday 2024-12-26');
    expect(show(-0.5, 'h:mm')).toBe('-12:00');
  });

  it('writes like the visitor', () => {
    const show = (value: number, code: string) =>
      format(value, code, 'fr-FR').replaceAll(/\s/g, ' ');

    expect(show(1_234_567.5, '#,##0.00')).toBe('1 234 567,50');
    expect(show(0.5, 'General')).toBe('0,5');
    expect(show(DATE, 'mm-dd-yy')).toBe('26/12/2024');
    expect(show(DATE, 'm/d/yy h:mm')).toBe('26/12/2024 14:35');
    expect(show(DATE, 'dddd d mmmm')).toBe('jeudi 26 décembre');
    expect(show(DATE, '[$-409]mmmm')).toBe('December');
  });

  it('gives the color', () => {
    const getColor = (value: CellValue, code: string) =>
      formatValue(value, code, { usesDates1904: false }).color;

    expect(getColor(5, '0;[Red]-0')).toBeUndefined();
    expect(getColor(-5, '0;[Red]-0')).toBe('#ff0000');
    expect(getColor(5, '[Color10]0')).toBe('#008000');
    expect(getColor('a', '0;0;0;[Blue]@')).toBe('#0000ff');
  });
});
