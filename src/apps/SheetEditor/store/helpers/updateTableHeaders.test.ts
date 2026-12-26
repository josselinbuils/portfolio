import { describe, expect, it } from 'vitest';

import {
  createTestWorkbook,
  setTestCells,
} from '../../formulas/helpers/createTestWorkbook';
import { updateTableHeaders } from './updateTableHeaders';

describe('updateTableHeaders', () => {
  it('renames the columns, also in the formulas', () => {
    const workbook = createTestWorkbook(
      {
        Costs: { A1: 'Tea', A2: 1, B1: 'Price', B2: '=[@Tea]*2' },
        Total: { A1: '=SUM(Teas[Tea])+SUM(Teas[Price])' },
      },
      {
        names: [{ formula: 'Teas[Tea]', name: 'All' }],
        tables: [
          {
            columns: ['Tea', 'Price'],
            hasTotals: false,
            name: 'Teas',
            range: { bottom: 1, left: 0, right: 1, top: 0 },
            sheetId: 'costs',
          },
        ],
      },
    );
    const [costs, total] = workbook.sheets;
    const { names, sheets, tables } = updateTableHeaders(
      { ...workbook, sheets: [setTestCells(costs, { A1: 'price' }), total] },
      costs,
    );
    const getFormula = (sheet: number, row: number, column: number) =>
      sheets[sheet].rows.get(row)?.cells.get(column)?.formula;

    // The two names have to be different
    expect(tables[0].columns).toEqual(['price2', 'Price']);
    expect(getFormula(0, 1, 1)).toBe('[@price2]*2');
    expect(getFormula(1, 0, 0)).toBe('SUM(Teas[price2])+SUM(Teas[Price])');
    expect(names[0].formula).toBe('Teas[price2]');
  });
});
