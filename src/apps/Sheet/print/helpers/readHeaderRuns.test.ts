import { describe, expect, it } from 'vitest';

import { readTheme } from '../../file/helpers/readTheme';
import { readHeaderRuns } from './readHeaderRuns';
import { splitHeaderText } from './splitHeaderText';

describe('readHeaderRuns', () => {
  const FIELDS = {
    date: '1/2/2026',
    fileName: 'Teas.xlsx',
    page: 4,
    pageCount: 12,
    sheetName: 'R&D',
    time: '3:04 PM',
  };
  const STYLE = { fontFamily: 'Arial', fontSize: 10 };

  /** The runs of the center, without the default style. */
  function getRuns(text: string) {
    return readHeaderRuns(
      splitHeaderText(text).center,
      FIELDS,
      STYLE,
      readTheme(),
    ).map(({ style, text: runText }) => ({
      ...Object.fromEntries(
        Object.entries(style).filter(
          ([name, value]) =>
            value && value !== STYLE[name as keyof typeof STYLE],
        ),
      ),
      text: runText,
    }));
  }

  function getText(text: string): string {
    return getRuns(text)
      .map((run) => run.text)
      .join('');
  }

  it('splits the parts', () => {
    expect(splitHeaderText('Tea&R&P&L&"Cambria,Bold"&&Co&CB')).toEqual({
      center: 'TeaB',
      left: '&"Cambria,Bold"&&Co',
      right: '&P',
    });
  });

  it('replaces the codes by what they stand for', () => {
    expect(getText('Page &P of &N')).toBe('Page 4 of 12');
    expect(getText('&P+1/&N-2 &P-A')).toBe('5/10 4-A');
    expect(getText('&Z&F - &A\n&D &T')).toBe(
      'Teas.xlsx - R&D\n1/2/2026 3:04 PM',
    );
    expect(getText('S&&P, &&&&, Health & Tea')).toBe('S&P, &&, Health & Tea');
  });

  it('gives their looks to the texts', () => {
    expect(getRuns('&"Tahoma,Bold Italic"&12a&B&Ub&U&Ec&E&S&Xd&X&Ye')).toEqual([
      {
        fontFamily: 'Tahoma',
        fontSize: 12,
        isBold: true,
        isItalic: true,
        text: 'a',
      },
      {
        fontFamily: 'Tahoma',
        fontSize: 12,
        isItalic: true,
        isUnderlined: true,
        text: 'b',
      },
      {
        fontFamily: 'Tahoma',
        fontSize: 12,
        isDoublyUnderlined: true,
        isItalic: true,
        text: 'c',
      },
      {
        fontFamily: 'Tahoma',
        fontSize: 12,
        isItalic: true,
        isStruck: true,
        isSuperscript: true,
        text: 'd',
      },
      {
        fontFamily: 'Tahoma',
        fontSize: 12,
        isItalic: true,
        isStruck: true,
        isSubscript: true,
        text: 'e',
      },
    ]);
    // The names in French, and the fonts of the theme
    expect(getRuns('&"-,Gras"a&"+,Normal"b&"Arial"c')).toEqual([
      { fontFamily: 'Calibri', isBold: true, text: 'a' },
      { fontFamily: 'Calibri Light', text: 'b' },
      { text: 'c' },
    ]);
    expect(getRuns('&KFF00001st&K04+0002&K01+0503')).toEqual([
      { color: '#FF0000', text: '1st' },
      { color: '#4472c4', text: '2' },
      { color: '#808080', text: '3' },
    ]);
  });
});
