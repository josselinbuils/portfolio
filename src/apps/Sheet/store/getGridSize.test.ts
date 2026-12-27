import { describe, expect, it } from 'vitest';

import { type Sheet } from '../types/Workbook';
import { getGridSize } from './getGridSize';
import { setCells } from './utils/cells';

describe('getGridSize', () => {
  const emptySheet = {
    merges: [],
    objects: [],
    rows: new Map(),
  } as unknown as Sheet;

  it('stops at Z and 1000 by default', () => {
    expect(getGridSize(emptySheet)).toEqual({ columns: 26, rows: 1000 });
  });

  it('goes as far as the cells and the merges, but for the whole lines', () => {
    const sheet = {
      ...setCells(emptySheet, [
        {
          cell: { styleIndex: 0, value: 1 },
          position: { column: 3, row: 1499 },
        },
      ]),
      merges: [
        { bottom: 1, left: 25, right: 29, top: 0 },
        { bottom: 3, left: 0, right: 16_383, top: 3 },
      ],
    };

    expect(getGridSize(sheet)).toEqual({ columns: 30, rows: 1500 });
  });

  it('has the lines that were added', () => {
    const change = { count: 2, index: 26, sheetId: '' };

    expect(
      getGridSize({
        ...emptySheet,
        changes: [
          { ...change, axis: 'column', type: 'insert' },
          { ...change, axis: 'row', type: 'delete' },
          { ...change, axis: 'row', count: 3, type: 'insert' },
        ],
      }),
    ).toEqual({ columns: 28, rows: 1003 });
  });
});
