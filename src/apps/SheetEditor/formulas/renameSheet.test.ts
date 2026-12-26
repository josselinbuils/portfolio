import { describe, expect, it } from 'vitest';

import { createTestWorkbook } from './helpers/createTestWorkbook';
import { renameSheet } from './renameSheet';

describe('renameSheet', () => {
  it('changes the name in the formulas and keeps the rest as it was written', () => {
    const workbook = createTestWorkbook(
      {
        Costs: { A1: 1 },
        Total: {
          A1: '=sum( COSTS!$A$1 , Total!B1)&"Costs!A1"',
          A2: '=SUM(Costs:Total!A1)',
          A3: '=1+1',
          A4: '=Costs!#REF!+1',
        },
      },
      { names: [{ formula: 'Costs!$A$1', name: 'First' }] },
    );
    const { names, sheets } = renameSheet(workbook, 'costs', "This year's");

    expect(sheets.map(({ name }) => name)).toEqual(["This year's", 'Total']);
    expect(names[0].formula).toBe("'This year''s'!$A$1");
    expect(
      [0, 1, 3].map((row) => sheets[1].rows.get(row)?.cells.get(0)?.formula),
    ).toEqual([
      `sum( 'This year''s'!$A$1 , Total!B1)&"Costs!A1"`,
      "SUM('This year''s:Total'!A1)",
      "'This year''s'!#REF!+1",
    ]);
    expect(sheets[1].rows.get(2)).toBe(workbook.sheets[1].rows.get(2));
  });
});
