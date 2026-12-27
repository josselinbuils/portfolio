import { describe, expect, it } from 'vitest';

import {
  type Sheet,
  type StructureChange,
  type Workbook,
} from '../types/Workbook';
import { getAddress } from './addresses';
import { changeStructure } from './changeStructure';
import { createTestWorkbook } from './helpers/createTestWorkbook';

describe('changeStructure', () => {
  const table = {
    columns: ['City', 'Price'],
    hasTotals: false,
    name: 'Trips',
    range: { bottom: 3, left: 0, right: 1, top: 0 },
    sheetId: 'main',
  };

  function change(
    workbook: Workbook,
    type: StructureChange['type'],
    axis: StructureChange['axis'],
    index: number,
    count = 1,
  ): Workbook {
    return changeStructure(workbook, {
      axis,
      count,
      index,
      sheetId: 'main',
      type,
    });
  }

  /** Formulas and values by address. */
  function getContents({ rows }: Sheet) {
    return Object.fromEntries(
      [...rows].flatMap(([row, { cells }]) =>
        [...cells].map(([column, { formula, value }]) => [
          getAddress({ column, row }),
          formula === undefined ? value : `=${formula}`,
        ]),
      ),
    );
  }

  it('moves the cells and all the references to them', () => {
    const workbook = createTestWorkbook(
      {
        Main: {
          A1: 1,
          A3: 3,
          B1: '=sum( A3:A1 )+A3',
          B3: '=A:A+$A$1+Other!A3',
        },
        Other: { A1: '=main!A3+A3+SUM(Main!2:3)' },
      },
      { names: [{ formula: 'Main!$A$3', name: 'Last' }] },
    );
    const inserted = change(workbook, 'insert', 'row', 1, 2);

    expect(getContents(inserted.sheets[0])).toEqual({
      A1: 1,
      A5: 3,
      B1: '=sum( A1:A5 )+A5',
      B5: '=A:A+$A$1+Other!A3',
    });
    expect(getContents(inserted.sheets[1])).toEqual({
      A1: '=Main!A5+A3+SUM(Main!4:5)',
    });
    expect(inserted.names[0].formula).toBe('Main!$A$5');

    const deleted = change(workbook, 'delete', 'row', 2);

    expect(getContents(deleted.sheets[0])).toEqual({
      A1: 1,
      B1: '=sum( A1:A2 )+#REF!',
    });
    expect(getContents(deleted.sheets[1])).toEqual({
      A1: '=Main!#REF!+A3+SUM(Main!2:2)',
    });
    expect(deleted.sheets[0].changes).toEqual([
      { axis: 'row', count: 1, index: 2, sheetId: 'main', type: 'delete' },
    ]);
  });

  it('moves what is around the cells', () => {
    const workbook = createTestWorkbook({ Main: { B2: { styleIndex: 3 } } });
    const sheet: Sheet = {
      ...workbook.sheets[0],
      columns: new Map([
        [1, { isHidden: true, width: 200 }],
        [4, { width: 50 }],
      ]),
      comments: new Map([['C1', { text: 'Note' }]]),
      conditionalFormats: [
        {
          ranges: [{ bottom: 5, left: 1, right: 3, top: 0 }],
          rule: { formula: 'B1>$A1', style: {}, type: 'formula' },
        },
      ],
      frozen: { columns: 3, rows: 1 },
      merges: [{ bottom: 0, left: 1, right: 2, top: 0 }],
    };
    const { sheets: inserted } = change(
      { ...workbook, sheets: [sheet] },
      'insert',
      'column',
      2,
    );
    const { sheets: deleted } = change(
      { ...workbook, sheets: [sheet] },
      'delete',
      'column',
      1,
    );

    expect(inserted[0]).toMatchObject({
      columns: new Map([
        [1, { isHidden: true, width: 200 }],
        [2, { width: 200 }],
        [5, { width: 50 }],
      ]),
      comments: new Map([['D1', { text: 'Note' }]]),
      conditionalFormats: [
        { ranges: [{ left: 1, right: 4 }], rule: { formula: 'B1>$A1' } },
      ],
      frozen: { columns: 4, rows: 1 },
      merges: [{ left: 1, right: 3 }],
    });
    expect(inserted[0].rows.get(1)?.cells.get(2)).toEqual({ styleIndex: 3 });
    expect(deleted[0]).toMatchObject({
      columns: new Map([[3, { width: 50 }]]),
      comments: new Map([['B1', { text: 'Note' }]]),
      conditionalFormats: [
        { ranges: [{ left: 1, right: 2 }], rule: { formula: 'B1>$A1' } },
      ],
      frozen: { columns: 2, rows: 1 },
      merges: [],
    });
  });

  it('changes the columns of a table', () => {
    const workbook = createTestWorkbook(
      {
        Main: {
          A1: 'City',
          B1: 'Price',
          D1: '=SUM(Trips[Price])+ROWS(Trips)',
          D2: '=COUNTA(Trips[City])',
        },
      },
      { tables: [table] },
    );
    const inserted = change(workbook, 'insert', 'column', 1);

    expect(inserted.tables[0]).toMatchObject({
      columns: ['City', 'Column1', 'Price'],
      range: { left: 0, right: 2 },
    });
    expect(getContents(inserted.sheets[0])).toMatchObject({
      B1: 'Column1',
      C1: 'Price',
    });

    const deleted = change(workbook, 'delete', 'column', 0);

    expect(deleted.tables[0].columns).toEqual(['Price']);
    expect(getContents(deleted.sheets[0])).toEqual({
      A1: 'Price',
      C1: '=SUM(Trips[Price])+ROWS(Trips)',
      C2: '=COUNTA(#REF!)',
    });

    const withoutTable = change(workbook, 'delete', 'column', 0, 2);

    expect(withoutTable.tables).toEqual([]);
    expect(getContents(withoutTable.sheets[0])).toMatchObject({
      B1: '=SUM(#REF!)+ROWS(#REF!)',
    });
  });

  it('refuses what would damage the sheet', () => {
    const arrayRange = { bottom: 7, left: 4, right: 4, top: 6 };
    const workbook = createTestWorkbook(
      {
        Main: {
          A1048576: 'End',
          E7: { arrayRange, formula: 'A1:A2', styleIndex: 0 },
        },
      },
      { tables: [table] },
    );

    expect(() => change(workbook, 'insert', 'row', 9)).toThrow('lost');
    expect(() => change(workbook, 'delete', 'row', 7)).toThrow('array');
    expect(() => change(workbook, 'delete', 'row', 0)).toThrow('Trips');
    expect(() => change(workbook, 'delete', 'row', 1, 3)).toThrow('Trips');
    expect(change(workbook, 'delete', 'row', 0, 4).tables).toEqual([]);
  });

  it('removes several groups of rows at once as one after the other', () => {
    const { sheets, ...others } = createTestWorkbook(
      {
        Main: {
          A1: 'City',
          A2: 2,
          A4: 4,
          A6: '=SUM(A2:A9)+A5',
          B1: 'Price',
          B8: '=A3+A7',
        },
      },
      { tables: [{ ...table, range: { ...table.range, bottom: 7 } }] },
    );
    const workbook = {
      ...others,
      sheets: [
        {
          ...sheets[0],
          frozen: { columns: 0, rows: 5 },
          merges: [{ bottom: 6, left: 3, right: 4, top: 2 }],
        },
      ],
    };
    const removals = [6, 4, 2].map((index): StructureChange => ({
      axis: 'row',
      count: 1,
      index,
      sheetId: 'main',
      type: 'delete',
    }));

    expect(changeStructure(workbook, removals)).toEqual(
      removals.reduce(changeStructure, workbook),
    );
    expect(changeStructure(workbook, [])).toBe(workbook);
  });
});
