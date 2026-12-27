import { describe, expect, it } from 'vitest';

import { formatValue } from './formatValue';
import { getInputText } from './getInputText';
import { parseInput } from './parseInput';

describe('parseInput', () => {
  const DAY = 45_652;

  function parse(text: string, locale = 'en-US') {
    return parseInput(text, { locale, usesDates1904: false });
  }

  it.each([
    ['', undefined, undefined],
    ['12', 12, undefined],
    ['-3.5', -3.5, undefined],
    ['.5', 0.5, undefined],
    ['-0', 0, undefined],
    ['1,234', 1234, '#,##0'],
    ['1,234.5', 1234.5, '#,##0.00'],
    ['(1,234)', -1234, '#,##0'],
    ['1e5', 100_000, '0.00E+00'],
    ['5%', 0.05, '0%'],
    ['7.25 %', 0.0725, '0.00%'],
    ['$4', 4, '"$"#,##0'],
    ['-$1,234.50', -1234.5, '"$"#,##0.00'],
    ['4.5 €', 4.5, '#,##0.00" €"'],
    ['true', true, undefined],
    ['#n/a', { error: '#N/A' }, undefined],
    ["'12", '12', undefined],
    ['12/26/2024', DAY, 'mm-dd-yy'],
    ['12/26/24', DAY, 'mm-dd-yy'],
    ['2024-12-26', DAY, 'mm-dd-yy'],
    ['26-Dec-2024', DAY, 'd-mmm-yy'],
    ['December 26, 2024', DAY, 'd-mmm-yy'],
    ['12/26/2024 6:00 PM', DAY + 0.75, 'm/d/yy h:mm'],
    ['10:30', 0.4375, 'h:mm'],
    ['10:30:00 pm', 0.9375, 'h:mm:ss AM/PM'],
    ['12 am', 0, 'h:mm AM/PM'],
    ['36:00', 1.5, '[h]:mm:ss'],
  ])('reads %j', (text, value, format) => {
    expect(parse(text)).toEqual({ format, value });
  });

  it.each([
    'hello',
    ' ',
    '3,5',
    '1,23',
    '1.2.3',
    '1.2.30',
    '3-4',
    '3/0',
    '13/32',
    '26/12/2024',
    '02/30/2024',
    '12/26/1850',
    'MARCH1',
    'Room 5',
    'Room 5 pm',
    '10:75',
    '13:00 PM',
    '5 pm 2',
    '--5',
    '$5%',
    '(5',
    '(-5)',
    '1 2',
    '1234567890123456',
  ])('keeps %j as a text', (text) => {
    expect(parse(text)).toEqual({ value: text });
  });

  it('reads the dates without a year or a day', () => {
    const getDay = (date: string) =>
      Date.parse(`${new Date().getFullYear()}-${date}`) / 86_400_000 + 25_569;

    expect(parse('12/26')).toEqual({ format: 'd-mmm', value: getDay('12-26') });
    expect(parse('26/12', 'fr-FR').value).toBe(getDay('12-26'));
    expect(parse('Jan 5').value).toBe(getDay('01-05'));
    expect(parse('26 déc', 'fr-FR').value).toBe(getDay('12-26'));
    expect(parse('décembre 2024', 'fr-FR')).toEqual({
      format: 'mmm-yy',
      value: DAY - 25,
    });
  });

  it('reads the fractions', () => {
    expect(parse('1 1/2')).toEqual({ format: '# ?/?', value: 1.5 });
    expect(parse('-2 03/16')).toEqual({ format: '# ??/??', value: -2.1875 });
    expect(parse('0 1/0').value).toBe('0 1/0');
  });

  it('follows the locale', () => {
    expect(parse('3,5', 'fr-FR').value).toBe(3.5);
    expect(parse('3.5', 'fr-FR').value).toBe(3.5);
    expect(parse('1 234,5', 'fr-FR').value).toBe(1234.5);
    expect(parse('1\u202F234,5', 'fr-FR').value).toBe(1234.5);
    expect(parse('26/12/2024', 'fr-FR').value).toBe(DAY);
    expect(parse('26 déc. 2024', 'fr-FR').value).toBe(DAY);
    expect(parse('12/26/2024', 'fr-FR').value).toBe('12/26/2024');
    expect(parse('1.234', 'de-DE').value).toBe(1234);
    expect(parse('3.5', 'de-DE').value).toBe('3.5');
    expect(parse('26.12.2024', 'de-DE').value).toBe(DAY);
    expect(parse('1’234.5', 'de-CH').value).toBe(1234.5);
    expect(parse('2024/12/26', 'ja-JP').value).toBe(DAY);
  });

  it('counts the days from 1904', () => {
    expect(
      parseInput('1904-01-02', { locale: 'en-US', usesDates1904: true }).value,
    ).toBe(1);
  });

  it.each(
    ['en-US', 'fr-FR', 'de-DE', 'ja-JP', 'ar-EG', 'bg-BG', 'ko-KR'].flatMap(
      (locale) =>
        (
          [
            ['12', 'General'],
            ['=1+1', 'General'],
            ["'a", 'General'],
            ['text', 'General'],
            [true, 'General'],
            [undefined, 'General'],
            [-1234.56, '#,##0'],
            [1.5e20, 'General'],
            [1e-7, 'General'],
            [0.07, '0%'],
            [DAY, 'd mmmm'],
            [DAY + 0.4375, 'h:mm'],
            [0.4375, 'h:mm'],
            [2.5, '[h]:mm'],
            [60, 'yyyy-mm-dd'],
            [-3, 'yyyy-mm-dd'],
          ] as const
        ).map(([value, format]) => [locale, value, format] as const),
    ),
  )('reads back what it edits in %s: %j with %s', (locale, value, format) => {
    const options = { locale, usesDates1904: false };

    expect(
      parseInput(getInputText(value, format, options), options).value,
    ).toEqual(value);
  });

  it('edits a value as the visitor writes it', () => {
    const options = { locale: 'fr-FR', usesDates1904: false };

    expect(getInputText(1234.5, '#,##0.00', options)).toBe('1234,5');
    expect(getInputText(0.035, '0%', options)).toBe('3,5%');
    expect(getInputText(DAY + 0.4375, 'd mmm', options)).toBe(
      '26/12/2024 10:30:00',
    );
  });

  it('gives formats that show what was typed', () => {
    const options = { locale: 'en-US', usesDates1904: false };

    for (const text of ['5%', '$4.50', '1,234', '12/26/2024', '10:30 AM']) {
      const { format = 'General', value } = parseInput(text, options);

      expect(formatValue(value, format, options).text).toBe(text);
    }
  });
});
