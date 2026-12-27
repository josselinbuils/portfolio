import { describe, expect, it } from 'vitest';

import { readPrintSettings } from '../../file/helpers/readPrintSettings';
import { parseXml } from '../../file/helpers/xml';
import { createAxis } from '../../store/utils/axis';
import { type Range, type StructureChange } from '../../types/Workbook';
import { createLayout, type Lines, type Titles } from './createLayout';

describe('createLayout', () => {
  /** 10 columns of 50 pixels, and a hidden one, on a paper with room for 600 x 800 pixels. */
  function getPages(
    xml: string,
    range: Partial<Range> = {},
    titles: Titles = {},
    changes?: StructureChange[],
  ) {
    const { pages, scale, width } = createLayout(
      {
        columns: createAxis(50, [[4, 0]]),
        rows: createAxis(20, []),
      },
      [{ bottom: 59, left: 0, right: 9, top: 0, ...range }],
      titles,
      readPrintSettings(
        parseXml(
          `<worksheet>${xml}<pageMargins left="1" right="1" top="1" bottom="1"/></worksheet>`,
        ),
      ),
      { height: 800 / 96 + 2, width: 600 / 96 + 2 },
      changes,
    );
    const getText = ({ first, last }: Lines) => `${first}-${last}`;

    return {
      pages: pages.map(
        (page) => `${getText(page.columns)} ${getText(page.rows)}`,
      ),
      scale: Math.round(scale * 100),
      width,
    };
  }

  it('fits the sheets that are a little too wide, and turns the pages', () => {
    expect(getPages('')).toEqual({
      pages: ['0-9 0-39', '0-9 40-59'],
      scale: 100,
      width: 792,
    });
    expect(getPages('', { right: 13 })).toMatchObject({
      pages: ['0-13 0-42', '0-13 43-59'],
      scale: 92,
      width: 792,
    });
    expect(getPages('', { right: 20 })).toMatchObject({
      pages: ['0-20 0-36', '0-20 37-59'],
      scale: 80,
      width: 992,
    });
    expect(getPages('', { bottom: 9, right: 40 })).toMatchObject({
      pages: ['0-16 0-9', '17-32 0-9', '33-40 0-9'],
      scale: 100,
    });
  });

  it('follows the settings of the file', () => {
    const breaks =
      '<rowBreaks><brk id="10"/></rowBreaks><colBreaks><brk id="3"/></colBreaks>';

    expect(getPages(breaks, { bottom: 19 }).pages).toEqual([
      '0-2 0-9',
      '0-2 10-19',
      '3-9 0-9',
      '3-9 10-19',
    ]);
    expect(
      getPages(
        `<pageSetup pageOrder="overThenDown"/>${breaks}`,
        { bottom: 19 },
        {},
        [{ axis: 'row', count: 2, index: 0, sheetId: '', type: 'insert' }],
      ).pages,
    ).toEqual(['0-2 0-11', '3-9 0-11', '0-2 12-19', '3-9 12-19']);
    expect(
      getPages('<pageSetup scale="50" orientation="landscape"/>'),
    ).toMatchObject({ pages: ['0-9 0-59'], scale: 50, width: 992 });
    expect(
      getPages(
        `<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><pageSetup fitToHeight="1"/>${breaks}`,
      ),
    ).toMatchObject({ pages: ['0-9 0-59'], scale: 66 });
    expect(
      getPages(
        '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><pageSetup fitToHeight="0"/>',
        { bottom: 99 },
      ).pages,
    ).toHaveLength(3);
  });

  it('repeats the titles', () => {
    expect(
      getPages('', { bottom: 99 }, { rows: { first: 1, last: 2 } }).pages,
    ).toEqual(['0-9 0-39', '0-9 40-77', '0-9 78-99']);
    // They would take most of the page
    expect(
      getPages('', { bottom: 99 }, { rows: { first: 0, last: 29 } }).pages,
    ).toEqual(['0-9 0-39', '0-9 40-79', '0-9 80-99']);
  });
});
