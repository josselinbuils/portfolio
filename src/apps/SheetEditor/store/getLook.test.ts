import { describe, expect, it } from 'vitest';

import { getTableChange } from './getLook';

describe('getTableChange', () => {
  const line = { color: '#4472c4', kind: 'solid', width: 1 } as const;
  const table = {
    columns: ['Tea', 'Price'],
    hasTotals: true,
    name: 'Teas',
    range: { bottom: 4, left: 1, right: 2, top: 1 },
    sheetId: 'main',
    style: {
      firstRowStripe: { fill: '#dae3f3' },
      headerRow: { fill: '#4472c4' },
      horizontal: line,
      totalRow: { isBold: true },
      wholeTable: { borderLeft: line, borderRight: line, borderTop: line },
    },
  };

  it('gives the stripes between the headers and the totals', () => {
    expect(
      [1, 2, 3, 4].map((row) => getTableChange(table, { column: 1, row }).fill),
    ).toEqual(['#4472c4', '#dae3f3', undefined, undefined]);
    expect(getTableChange(table, { column: 1, row: 4 }).isBold).toBe(true);
  });

  it('draws the lines around the table and between its rows', () => {
    expect(getTableChange(table, { column: 2, row: 4 })).toMatchObject({
      borderBottom: undefined,
      borderLeft: undefined,
      borderRight: line,
      borderTop: line,
    });
  });
});
