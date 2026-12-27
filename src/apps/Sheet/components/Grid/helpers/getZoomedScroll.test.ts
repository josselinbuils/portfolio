import { describe, expect, it } from 'vitest';

import { type Sheet, type Workbook } from '../../../types/Workbook';
import { getZoomedScroll } from './getZoomedScroll';
import { createView, getCellAt, type GridView } from './view';

describe('getZoomedScroll', () => {
  const sheet = {
    columns: new Map([[1, { width: 133 }]]),
    defaultColumnWidth: 67,
    defaultRowHeight: 21,
    frozen: { columns: 1, rows: 2 },
    rows: new Map(),
  } as unknown as Sheet;

  function getView(zoom: number, scrollLeft = 0, scrollTop = 0): GridView {
    return createView(
      {} as Workbook,
      sheet,
      { height: 600, scrollLeft, scrollTop, width: 900 },
      zoom,
    );
  }

  it.each([0.5, 0.83, 1.1, 1.37, 2])(
    'keeps the cell under the pointer at %d',
    (zoom) => {
      const last = getView(1, 670, 210_000);
      const point = { x: 431, y: 287 };
      const { left, top } = getZoomedScroll(
        last,
        getView(zoom),
        { column: 0, row: 0 },
        point,
      );

      expect(
        getCellAt(
          getView(zoom, left * zoom, top * zoom),
          point.x / zoom,
          point.y / zoom,
        ),
      ).toEqual(getCellAt(last, point.x, point.y));
    },
  );

  it('keeps the first cells, and shows the active one if it was there', () => {
    const last = getView(1, 67, 2100);

    // Scrolled by one column of 67 pixels and 100 rows of 21
    expect(getZoomedScroll(last, getView(2), { column: 50, row: 0 })).toEqual({
      left: 67,
      top: 2100,
    });
    expect(
      getZoomedScroll(getView(1), getView(2), { column: 1, row: 3 }),
    ).toEqual({ left: 0, top: 0 });
    // The row 120 ends 13 pixels below the 300 that are left
    expect(getZoomedScroll(last, getView(2), { column: 0, row: 120 }).top).toBe(
      32 + 121 * 21 - 300,
    );
  });
});
