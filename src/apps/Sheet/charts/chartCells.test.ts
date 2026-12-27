import { describe, expect, it } from 'vitest';

import { createTestWorkbook } from '../formulas/helpers/createTestWorkbook';
import { calculate } from '../store/calculator';
import { type CellStyle } from '../types/CellStyle';
import { type OpenedFile } from '../types/OpenedFile';
import { type Workbook } from '../types/Workbook';
import {
  createSeries,
  getCellsText,
  getChartCells,
  parseCells,
} from './chartCells';
import { createChart } from './helpers/chartXml';
import { readChart } from './readChart';

describe('chartCells', () => {
  const styles = ['General', 'yyyy-mm-dd'].map(
    (format) => ({ format }) as CellStyle,
  );

  const TABLE = {
    A1: 'Month',
    A2: 'Jan',
    A3: 'Feb',
    B1: 'Tea',
    B2: 5,
    B3: 7,
    C1: 'Coffee',
    C2: 3,
    C3: 4,
  };

  function open(
    content: Parameters<typeof createTestWorkbook>[0][string],
  ): Workbook {
    const workbook = createTestWorkbook({ 'My sheet': content }, { styles });

    calculate({ file: {} as OpenedFile, workbook });

    return workbook;
  }

  function guess(workbook: Workbook, text: string, isInColumns?: boolean) {
    return createSeries(
      workbook,
      parseCells(workbook, workbook.sheets[0], text, isInColumns),
    );
  }

  it('finds the names and the categories of a table', () => {
    const workbook = open(TABLE);

    expect(guess(workbook, 'A1:C3')).toEqual({
      kind: 'Column',
      series: [
        {
          categories: "'My sheet'!$A$2:$A$3",
          hasNumericCategories: false,
          name: "'My sheet'!$B$1",
          values: "'My sheet'!$B$2:$B$3",
        },
        {
          categories: "'My sheet'!$A$2:$A$3",
          hasNumericCategories: false,
          name: "'My sheet'!$C$1",
          values: "'My sheet'!$C$2:$C$3",
        },
      ],
    });
    expect(guess(workbook, 'A1:C3', false).series).toMatchObject([
      { name: "'My sheet'!$A$2", values: "'My sheet'!$B$2:$C$2" },
      { name: "'My sheet'!$A$3" },
    ]);
  });

  it('only takes the filled cells of whole columns, even apart', () => {
    const { series } = guess(open(TABLE), 'A:A,C:C');

    expect(series).toMatchObject([
      {
        categories: "'My sheet'!$A$2:$A$3",
        values: "'My sheet'!$C$2:$C$3",
      },
    ]);
  });

  it('takes the years for categories, and pairs of numbers for points', () => {
    const years = { A1: 'Year', A2: 2024, A3: 2025, B1: 'Sales', B2: 5, B3: 6 };

    expect(guess(open(years), 'A1:B3')).toMatchObject({
      kind: 'Column',
      series: [{ categories: "'My sheet'!$A$2:$A$3" }],
    });
    expect(guess(open({ ...years, A2: 1.5, A3: 4 }), 'A1:B3').kind).toBe(
      'Scatter',
    );
  });

  it('draws a line for dates', () => {
    const [A1, A2, A3] = [46000, 46007, 46020].map((value) => ({
      styleIndex: 1,
      value,
    }));

    expect(guess(open({ A1, A2, A3, B1: 1, B2: 2, B3: 3 }), 'A1:B3')).toEqual({
      kind: 'Line',
      series: [
        {
          categories: "'My sheet'!$A$1:$A$3",
          hasNumericCategories: true,
          values: "'My sheet'!$B$1:$B$3",
        },
      ],
    });
  });

  it('refuses what has no value or does not go together', () => {
    const workbook = open(TABLE);

    expect(() => guess(workbook, 'E1:F9')).toThrow('needs a range');
    expect(() => guess(workbook, 'tea')).toThrow('needs a range');
    expect(() => guess(workbook, 'A1:A3,C2:C3')).toThrow('the same rows');
  });

  it.each(['A1:C3', 'A1:A3,C1:C3', 'B2:C3'])(
    'gives the cells of a chart again: %s',
    (text) => {
      const workbook = open(TABLE);

      for (const isInColumns of [false, true]) {
        const cells = parseCells(
          workbook,
          workbook.sheets[0],
          text,
          isInColumns,
        );

        if (!isInColumns && cells.areas.length > 1) {
          continue;
        }
        const { kind, series } = createSeries(workbook, cells);
        const chart = readChart({ source: createChart(kind, series, false) });
        const newCells = chart && getChartCells(workbook, chart);

        expect(newCells?.isInColumns).toBe(isInColumns);
        expect(newCells && getCellsText(newCells, workbook.sheets[0])).toBe(
          text,
        );
      }
    },
  );
});
