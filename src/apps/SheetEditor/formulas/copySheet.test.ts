import { describe, expect, it } from 'vitest';

import { copySheet } from './copySheet';
import { createTestWorkbook } from './helpers/createTestWorkbook';

describe('copySheet', () => {
  it('gives its own tables and names to the copy', () => {
    const table = {
      columns: ['Price'],
      hasTotals: false,
      range: { bottom: 1, left: 0, right: 0, top: 0 },
    };
    const workbook = createTestWorkbook(
      {
        Costs: {
          A1: 'Price',
          A2: 1,
          B1: '=SUM(Teas[Price])+Costs!A2+Total!A1',
        },
        Total: { A1: '=SUM(Teas[Price])' },
      },
      {
        names: [{ formula: 'Costs!$A$2', name: 'First', sheetId: 'costs' }],
        tables: [
          { ...table, name: 'Teas', sheetId: 'costs' },
          { ...table, name: 'teas2', sheetId: 'total' },
        ],
      },
    );
    const { names, sheets, tables } = copySheet(workbook, workbook.sheets[0], {
      id: 'copy',
      name: 'Costs (2)',
    });

    expect(sheets.map(({ id }) => id)).toEqual(['costs', 'copy', 'total']);
    expect(sheets[1].rows.get(0)?.cells.get(1)?.formula).toBe(
      "SUM(Teas3[Price])+'Costs (2)'!A2+Total!A1",
    );
    expect(sheets[2]).toBe(workbook.sheets[1]);
    expect(names[1]).toEqual({
      formula: "'Costs (2)'!$A$2",
      name: 'First',
      sheetId: 'copy',
    });
    expect(tables[2]).toMatchObject({ name: 'Teas3', sheetId: 'copy' });
  });

  it('never gives the address of a cell as a name', () => {
    const { sheets, tables } = createTestWorkbook(
      { Costs: { A1: 'Price' } },
      {
        tables: [
          {
            columns: ['Price'],
            hasTotals: false,
            name: 'Tax',
            range: { bottom: 1, left: 0, right: 0, top: 0 },
            sheetId: 'costs',
          },
        ],
      },
    );
    const workbook = { ...createTestWorkbook({}), sheets, tables };

    expect(
      copySheet(workbook, sheets[0], { id: 'copy', name: 'Copy' }).tables[1]
        .name,
    ).toBe('Tax_2');
  });
});
