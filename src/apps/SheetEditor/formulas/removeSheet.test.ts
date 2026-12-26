import { describe, expect, it } from 'vitest';

import { createTestWorkbook } from './helpers/createTestWorkbook';
import { removeSheet } from './removeSheet';

describe('removeSheet', () => {
  it('leaves no reference to the sheet nor to its tables', () => {
    const { names, sheets, tables } = removeSheet(
      createTestWorkbook(
        {
          East: { A1: 1 },
          North: { A1: 2 },
          South: { A1: 3 },
          Total: {
            A1: '=East!A1+North!A1',
            A2: '=SUM(East:South!A1)',
            A3: '=SUM(East:North!A1)+SUM(North:South!A1)',
            A4: '=SUM(Costs[Price])',
          },
        },
        {
          names: [
            { formula: 'East!$A$1', name: 'First' },
            { formula: 'South!$A$1', name: 'Local', sheetId: 'east' },
          ],
          tables: [
            {
              columns: ['Price'],
              hasTotals: false,
              name: 'Costs',
              range: { bottom: 1, left: 0, right: 0, top: 0 },
              sheetId: 'east',
            },
          ],
        },
      ),
      'east',
    );

    expect(sheets.map(({ name }) => name)).toEqual(['North', 'South', 'Total']);
    expect(
      [0, 1, 2, 3].map((row) => sheets[2].rows.get(row)?.cells.get(0)?.formula),
    ).toEqual([
      '#REF!+North!A1',
      "SUM('North:South'!A1)",
      'SUM(North!A1)+SUM(North:South!A1)',
      'SUM(#REF!)',
    ]);
    expect(names).toEqual([{ formula: '#REF!', name: 'First' }]);
    expect(tables).toEqual([]);
  });
});
