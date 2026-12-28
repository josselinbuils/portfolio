import { describe, expect, it } from 'vitest';

import { type Sheet, type Workbook } from '../../../types/Workbook';
import {
  createView,
  getCellAt,
  getPanes,
  getRangeRect,
  getScrollTo,
} from './view';

describe('view', () => {
  const sheet = {
    columns: new Map([[1, { width: 200 }]]),
    defaultColumnWidth: 100,
    defaultRowHeight: 20,
    frozen: { columns: 1, rows: 1 },
    rows: new Map(),
  } as unknown as Sheet;
  // Headers of 48 by 32 pixels
  const viewport = {
    height: 432,
    scrollLeft: 250,
    scrollTop: 1000,
    width: 848,
  };
  const size = { columns: 26, rows: 999 };
  const view = createView({} as Workbook, sheet, viewport, 1, 1, size);

  it('finds the cell at a point, frozen or not', () => {
    expect(getCellAt(view, 54, 40)).toEqual({ column: 0, row: 0 });
    expect(getCellAt(view, 154, 60)).toEqual({ column: 2, row: 51 });
    expect(getCellAt(view, 0, 0)).toEqual({ column: 0, row: 0 });
  });

  it('keeps the width of the headers when it scrolls', () => {
    const getHeaderWidths = (rows: number) =>
      [0, 25_000].map(
        (scrollTop) =>
          createView({} as Workbook, sheet, { ...viewport, scrollTop }, 1, 1, {
            columns: 26,
            rows,
          }).headerWidth,
      );

    expect(getHeaderWidths(999)).toEqual([48, 48]);
    expect(getHeaderWidths(1500)).toEqual([56, 56]);
  });

  it('gives the visible cells of each pane', () => {
    expect(getPanes(view).map(({ range }) => range)).toEqual([
      { bottom: 0, left: 0, right: 0, top: 0 },
      { bottom: 0, left: 2, right: 9, top: 0 },
      { bottom: 69, left: 0, right: 0, top: 51 },
      { bottom: 69, left: 2, right: 9, top: 51 },
    ]);
  });

  it('stops at the last cells', () => {
    const shortView = createView(
      {} as Workbook,
      sheet,
      { height: 432, scrollLeft: 0, scrollTop: 0, width: 848 },
      1,
      1,
      { columns: 5, rows: 10 },
    );

    expect(getCellAt(shortView, 800, 400)).toEqual({ column: 4, row: 9 });
    expect(getPanes(shortView).at(-1)).toMatchObject({
      range: { bottom: 9, left: 1, right: 4, top: 1 },
      rect: { height: 180, width: 500, x: 148, y: 52 },
    });
  });

  it('places a range', () => {
    expect(
      getRangeRect(view, { bottom: 60, left: 2, right: 3, top: 60 }),
    ).toEqual({ height: 20, width: 200, x: 98, y: 232 });
  });

  it('scrolls only as much as needed', () => {
    expect(getScrollTo(view, { column: 3, row: 55 })).toEqual({
      left: 250,
      top: 1000,
    });
    expect(getScrollTo(view, { column: 1, row: 100 })).toEqual({
      left: 0,
      top: 1620,
    });
  });
});
