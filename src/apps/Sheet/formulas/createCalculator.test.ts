import { describe, expect, it } from 'vitest';

import { type FilterColumns } from '../types/Filter';
import { type CellValue, type Workbook } from '../types/Workbook';
import { parseAddress } from './addresses';
import { type Calculator, createCalculator } from './createCalculator';
import { createTestWorkbook, setTestCells } from './helpers/createTestWorkbook';

describe('createCalculator', () => {
  type Cells = Parameters<typeof setTestCells>[1];

  /** With cells changed in the first sheet. */
  function edit(workbook: Workbook, cells: Cells): Workbook {
    const [sheet, ...sheets] = workbook.sheets;

    return { ...workbook, sheets: [setTestCells(sheet, cells), ...sheets] };
  }

  function getPosition(address: string) {
    return parseAddress(address) ?? { column: -1, row: -1 };
  }

  /** Values of cells of the first sheet, whose name is Main. */
  function getValues(calculator: Calculator, ...addresses: string[]) {
    return addresses.map((address) =>
      calculator.getValue('main', getPosition(address)),
    );
  }

  /** Results of formulas next to some cells. */
  function run(formulas: string[], cells: Cells = {}, sheets = {}) {
    const calculator = createCalculator(
      createTestWorkbook({
        Main: {
          ...cells,
          ...Object.fromEntries(
            formulas.map((formula, index) => [`J${index + 1}`, `=${formula}`]),
          ),
        },
        ...sheets,
      }),
    );

    return getValues(
      calculator,
      ...formulas.map((_, index) => `J${index + 1}`),
    );
  }

  const error = (name: string): CellValue => ({ error: name });

  it('follows the rules of Excel for the operators', () => {
    expect(
      run([
        '-2^2',
        '2^3^2',
        '0.1+0.2-0.3',
        '"10"+TRUE',
        '"b">"A"',
        'TRUE>"z"',
        '1&2',
        '50%*4',
        '1/0',
        '"a"+1',
        'A1=""',
        'A1=0',
      ]),
    ).toEqual([
      4,
      64,
      0,
      11,
      true,
      true,
      '12',
      2,
      error('#DIV/0!'),
      error('#VALUE!'),
      true,
      true,
    ]);
  });

  it('reads the other sheets, whole columns, names and tables', () => {
    const table = {
      columns: ['City', 'Price'],
      hasTotals: true,
      name: 'Trips',
      range: { bottom: 3, left: 0, right: 1, top: 0 },
      sheetId: 'my data',
    };
    const calculator = createCalculator(
      createTestWorkbook(
        {
          Main: {
            A1: "=SUM('My data'!B:B)",
            A2: '=SUM(Trips[Price])',
            A3: '=Rate*2',
            A4: "=COUNTA('My data'!A2:A9)",
            A5: '=SUM(Missing!A1)',
            A6: '=Trips[[#Totals],[Price]]',
          },
          'My data': {
            A1: 'City',
            A2: 'Lyon',
            A3: 'Oslo',
            B1: 'Price',
            B2: 3,
            B3: 4,
            B4: '=SUBTOTAL(9,Trips[Price])',
          },
        },
        {
          names: [{ formula: '$B$9+0.5', name: 'rate' }],
          tables: [table],
        },
      ),
    );

    expect(getValues(calculator, 'A1', 'A2', 'A3', 'A4', 'A5', 'A6')).toEqual([
      14,
      7,
      1,
      2,
      error('#REF!'),
      7,
    ]);
  });

  it('keeps the values of the file until something that they depend on changes', () => {
    const workbook = createTestWorkbook({
      Main: {
        A1: 1,
        B1: { formula: 'A1*2', styleIndex: 0, value: 100 },
        C1: { formula: 'D1*2', styleIndex: 0, value: 200 },
      },
    });
    const calculator = createCalculator(workbook);

    expect(getValues(calculator, 'B1', 'C1')).toEqual([100, 200]);
    calculator.update(edit(workbook, { A1: 5 }));
    expect(getValues(calculator, 'B1', 'C1')).toEqual([10, 200]);
    calculator.update(workbook);
    expect(getValues(calculator, 'B1', 'C1')).toEqual([2, 200]);
  });

  it('calculates everything when the file says that its values are old', () => {
    const workbook = createTestWorkbook({
      Main: { A1: 1, B1: { formula: 'A1+1', styleIndex: 0, value: 0 } },
    });
    const getB1 = (hasOldValues: boolean) =>
      getValues(createCalculator({ ...workbook, hasOldValues }), 'B1');

    expect(getB1(false)).toEqual([0]);
    expect(getB1(true)).toEqual([2]);
  });

  it('keeps the value of a function that it does not know, which may be outdated', () => {
    const workbook = createTestWorkbook({
      Main: {
        A1: 1,
        B1: { formula: 'CUBEVALUE(A1)', styleIndex: 0, value: 7 },
        C1: { formula: 'B1+1', styleIndex: 0, value: 8 },
        D1: '=IF(TRUE,A1,CUBEVALUE(A1))',
      },
    });
    const calculator = createCalculator(workbook);
    const getOutdated = () =>
      ['A1', 'B1', 'C1', 'D1'].filter((address) =>
        calculator.isOutdated('main', getPosition(address)),
      );

    expect(getOutdated()).toEqual([]);
    calculator.update(edit(workbook, { A1: 2 }));
    expect(getValues(calculator, 'B1', 'C1', 'D1')).toEqual([7, 8, 2]);
    expect(getOutdated()).toEqual(['B1', 'C1']);
  });

  it('gives an error to the cells that depend on themselves', () => {
    const workbook = createTestWorkbook({
      Main: { A1: '=B1', B1: '=C1+1', C1: '=SUM(A1:A3)', D1: '=IFERROR(A1,9)' },
    });
    const calculator = createCalculator(workbook);

    expect(getValues(calculator, 'A1', 'B1', 'C1', 'D1')).toEqual([
      error('#REF!'),
      error('#REF!'),
      error('#REF!'),
      9,
    ]);
    calculator.update(edit(workbook, { A1: 1 }));
    expect(getValues(calculator, 'B1', 'C1', 'D1')).toEqual([2, 1, 1]);
  });

  it('calculates a chain of 100,000 cells', () => {
    const workbook = createTestWorkbook({ Main: {} });
    const rows = new Map(
      Array.from({ length: 100_000 }, (_, row) => {
        const cell =
          row === 0
            ? { styleIndex: 0, value: 1 }
            : { formula: `A${row}+1`, styleIndex: 0 };

        return [row, { cells: new Map([[0, cell]]) }];
      }),
    );
    const longWorkbook = {
      ...workbook,
      sheets: [{ ...workbook.sheets[0], rows }],
    };
    const calculator = createCalculator(longWorkbook);

    expect(getValues(calculator, 'A100000')).toEqual([100_000]);
    calculator.update(edit(longWorkbook, { A1: 2 }));
    expect(getValues(calculator, 'A100000')).toEqual([100_001]);
  });

  it('fills the next cells with the result of a dynamic formula', () => {
    const workbook = createTestWorkbook({
      Main: { A1: 3, A2: 1, A3: 2, C1: '=SORT(A1:A3)', D1: '=SUM(C1#)' },
    });
    const calculator = createCalculator(workbook);

    expect(getValues(calculator, 'C1', 'C2', 'C3', 'D1')).toEqual([1, 2, 3, 6]);
    expect(calculator.getFilledRange('main', getPosition('C1'))).toEqual({
      bottom: 2,
      left: 2,
      right: 2,
      top: 0,
    });
    calculator.update(edit(workbook, { C3: 'taken' }));
    expect(getValues(calculator, 'C1', 'C2', 'C3')).toEqual([
      error('#SPILL!'),
      undefined,
      'taken',
    ]);
    calculator.update(workbook);
    expect(getValues(calculator, 'C2', 'C3')).toEqual([2, 3]);
  });

  it('gives all the values of an array formula to its cells', () => {
    const arrayRange = { bottom: 2, left: 2, right: 2, top: 0 };

    expect(
      getValues(
        createCalculator(
          createTestWorkbook({
            Main: {
              A1: 1,
              A2: 2,
              C1: { arrayRange, formula: 'A1:A2*10', styleIndex: 0 },
            },
          }),
        ),
        'C1',
        'C2',
        'C3',
      ),
    ).toEqual([10, 20, error('#N/A')]);
  });

  it('finds values whatever their case', () => {
    expect(
      run(
        [
          'VLOOKUP("LYON",A1:B3,2,FALSE)',
          'INDEX(B:B,MATCH("o*",A:A,0))',
          'XLOOKUP("Nice",A1:A3,B1:B3,"none")',
          'SUMIFS(B1:B3,A1:A3,"<>Paris",B1:B3,">1")',
          'COUNTIF(A1:A9,"*")',
          'VLOOKUP("Rome",A1:B3,2,FALSE)',
        ],
        { A1: 'Paris', A2: 'Lyon', A3: 'Oslo', B1: 1, B2: 2, B3: 3 },
      ),
    ).toEqual([2, 3, 'none', 5, 3, error('#N/A')]);
  });

  it('counts the errors only where Excel does', () => {
    expect(
      run(
        [
          'SUBTOTAL(2,A1:A4)',
          'SUBTOTAL(3,A1:A4)',
          'SUBTOTAL(9,A1:A4)',
          'AGGREGATE(9,6,A1:A4)',
          'COUNT(A1:A4)',
        ],
        { A1: 1, A2: error('#N/A'), A3: 'a' },
      ),
    ).toEqual([1, 3, error('#N/A'), 1, 1]);
  });

  it('calculates again when a sheet, a name or a hidden row changes', () => {
    const workbook = createTestWorkbook(
      {
        Main: {
          A1: 1,
          A2: 2,
          B1: '=Rate',
          B2: '=SUBTOTAL(109,A1:A2)',
          B3: '=Other!A1',
        },
        Other: { A1: 5 },
      },
      { names: [{ formula: '10', name: 'Rate' }] },
    );
    const calculator = createCalculator(workbook);
    const [main] = workbook.sheets;

    expect(getValues(calculator, 'B1', 'B2', 'B3')).toEqual([10, 3, 5]);
    calculator.update({
      ...workbook,
      names: [{ formula: '20', name: 'Rate' }],
      sheets: [
        {
          ...main,
          rows: new Map(main.rows).set(0, {
            cells: new Map(main.rows.get(0)?.cells),
            isHidden: true,
          }),
        },
      ],
    });
    expect(getValues(calculator, 'B1', 'B2', 'B3')).toEqual([
      20,
      2,
      error('#REF!'),
    ]);
  });

  it('evaluates a formula as if it were in a cell', () => {
    const calculator = createCalculator(
      createTestWorkbook({ Main: { A1: 1, A2: 2, B1: '=A1*2' } }),
    );
    const evaluate = (formula: string) =>
      calculator.evaluate(formula, 'main', { column: 3, row: 1 });

    expect(evaluate('AND(B1=2,ROW()=2)')).toBe(true);
    expect(evaluate('SUM((A1:A2>1)*A1:A2)')).toBe(2);
    expect(evaluate('1+')).toEqual(error('#NAME?'));
  });

  it('follows the references to several sheets, and marks what it cannot read', () => {
    const workbook = createTestWorkbook({
      Main: { A1: 1 },
      May: { A1: 2 },
      Sep: { A1: 4 },
      Total: {
        A1: { formula: 'SUM(Main:Sep!A1)', styleIndex: 0, value: 7 },
        A2: { formula: 'A1*10', styleIndex: 0, value: 70 },
        B1: { formula: 'LAMBDA(x,x*10)(Main!A1)', styleIndex: 0, value: 10 },
        B2: { formula: 'B1+1', styleIndex: 0, value: 11 },
      },
    });
    const calculator = createCalculator(workbook);
    const getTotal = (address: string) =>
      calculator.getValue('total', getPosition(address));
    calculator.update(edit(workbook, { A1: 100 }));

    expect(['A1', 'A2'].map(getTotal)).toEqual([106, 1060]);
    expect(
      ['A1', 'B1', 'B2'].map((address) =>
        calculator.isOutdated('total', getPosition(address)),
      ),
    ).toEqual([false, true, true]);

    calculator.update({ ...workbook, sheets: workbook.sheets.toSpliced(1, 1) });
    expect(getTotal('A1')).toBe(5);
  });

  it('keeps the values of the formulas that use their own result step by step', () => {
    const workbook = createTestWorkbook(
      {
        Main: {
          A1: 1,
          B1: { formula: 'A1+B2/2', styleIndex: 0, value: 1.5 },
          B2: { formula: 'B1-A1', styleIndex: 0, value: 1 },
        },
      },
      { isIterative: true },
    );
    const calculator = createCalculator(workbook);
    calculator.update(edit(workbook, { A1: 2 }));

    expect(getValues(calculator, 'B1', 'B2')).toEqual([1.5, 1]);
    expect(calculator.isOutdated('main', getPosition('B1'))).toBe(true);
  });

  it('gives the current date as soon as a file is opened', () => {
    const calculator = createCalculator(
      createTestWorkbook({
        Main: {
          A1: { formula: 'TODAY()', styleIndex: 0, value: 45_292 },
          A2: { formula: 'A1-45292', styleIndex: 0, value: 0 },
          A3: { formula: '1+1', styleIndex: 0, value: 5 },
        },
      }),
    );
    const [today, days, sum] = getValues(calculator, 'A1', 'A2', 'A3');

    expect(today).toBeGreaterThan(46_000);
    expect(days).toBe(Number(today) - 45_292);
    expect(sum).toBe(5);
  });

  it('leaves the rows hidden by a filter out of the subtotals', () => {
    const { sheets, ...workbook } = createTestWorkbook({
      Main: {
        A1: 'Price',
        A2: 1,
        A3: 10,
        A4: 100,
        B1: '=SUBTOTAL(9,A2:A4)',
        B2: '=SUBTOTAL(109,A2:A4)',
        B3: '=SUM(A2:A4)',
      },
    });
    const [sheet] = sheets;
    const rows = new Map(sheet.rows).set(2, {
      cells: new Map(sheet.rows.get(2)?.cells),
      isHidden: true,
    });
    const range = { bottom: 3, left: 0, right: 0, top: 0 };
    const getTotals = (columns: FilterColumns) =>
      getValues(
        createCalculator({
          ...workbook,
          sheets: [{ ...sheet, filter: { columns, range }, rows }],
        }),
        'B1',
        'B2',
        'B3',
      );

    expect(
      getTotals(new Map([[0, { criterion: { type: 'unknown' } }]])),
    ).toEqual([101, 101, 111]);
    expect(getTotals(new Map())).toEqual([111, 101, 111]);
  });

  it('counts the first row of a table without titles', () => {
    const calculator = createCalculator(
      createTestWorkbook(
        { Main: { A1: 1, A2: 2, A3: 5, D1: '=SUM(Items[Price])' } },
        {
          tables: [
            {
              columns: ['Price'],
              hasNoHeaders: true,
              hasTotals: false,
              name: 'Items',
              range: { bottom: 2, left: 0, right: 0, top: 0 },
              sheetId: 'main',
            },
          ],
        },
      ),
    );

    expect(getValues(calculator, 'D1')).toEqual([8]);
  });

  it('gives all the values of the ranges to the dynamic formulas', () => {
    const cells = { A1: 1, A2: 2, A3: 3, B1: 10, B2: 20, B3: 30 };
    const calculator = createCalculator(
      createTestWorkbook({
        Main: {
          ...cells,
          C5: { formula: 'SUM(A1:A3*B1:B3)', isDynamic: true, styleIndex: 0 },
          D5: { formula: 'SUM(A1:A3)', isDynamic: true, styleIndex: 0 },
          E5: { formula: 'A1:A3', isDynamic: true, styleIndex: 0 },
        },
      }),
    );
    const getRange = (address: string) =>
      calculator.getFilledRange('main', getPosition(address));

    expect(getValues(calculator, 'C5', 'D5', 'E5', 'E7')).toEqual([
      140, 6, 1, 3,
    ]);
    // The files only tell it for the formulas that need it
    expect(getRange('C5')).toEqual({ bottom: 4, left: 2, right: 2, top: 4 });
    expect(getRange('D5')).toBeUndefined();
    expect(getRange('E5')).toEqual({ bottom: 6, left: 4, right: 4, top: 4 });
    expect(run(['0', 'SUM(A1:A3*B1:B3)'], cells)).toEqual([0, 40]);
  });

  it('tells an empty argument from a missing one', () => {
    const cells = { A1: 'aa', A2: 'cc', A3: 'dd', B1: 10, B2: 20, B3: 30 };

    expect(
      run(
        [
          'VLOOKUP("bb",A1:B3,2,)',
          'VLOOKUP("bb",A1:B3,2)',
          'MATCH("bb",A1:A3,)',
          'MATCH("bb",A1:A3)',
          'ADDRESS(2,3,,TRUE)',
        ],
        cells,
      ),
    ).toEqual([error('#N/A'), 10, error('#N/A'), 1, '$C$2']);
  });

  it('searches to the left with the columns in another order', () => {
    const cells = {
      A1: 'n1',
      A2: 'n2',
      A3: 'n3',
      B1: 'k1',
      B2: 'k2',
      B3: 'k3',
    };

    expect(
      run(
        [
          'VLOOKUP("k2",IF({1,0},B1:B3,A1:A3),2,0)',
          '0',
          'VLOOKUP("k2",CHOOSE({1,2},B1:B3,A1:A3),2,0)',
        ],
        cells,
      ),
    ).toEqual(['n2', 0, 'n2']);
  });

  it('counts a year between two ends of February', () => {
    expect(
      run([
        'YEARFRAC(DATE(2023,2,28),DATE(2024,2,29))',
        'YEARFRAC(DATE(2024,2,29),DATE(2025,2,28))',
        'YEARFRAC(DATE(2024,2,29),DATE(2024,2,29))',
      ]),
    ).toEqual([1, 1, 0]);
  });

  it('compares the characters in the same way everywhere', () => {
    expect(
      run(
        [
          'COUNTIF(A1:A9,"m2")',
          'COUNTIF(A1:B9,"m2")',
          'A3=A4',
          'MATCH("M2",A1:A9,0)',
        ],
        { A3: 'm\u00b2', A4: 'm2' },
      ),
    ).toEqual([1, 1, false, 4]);
  });

  it('stops the formulas that are too long', () => {
    const start = performance.now();
    const names = Array.from({ length: 40 }, (_, index) => ({
      formula: index > 0 ? `twice_${index - 1}+twice_${index - 1}` : '1',
      name: `twice_${index}`,
    }));
    const calculator = createCalculator(
      createTestWorkbook(
        {
          Main: {
            A1: '=twice_39',
            A2: '=SUM(SEQUENCE(1000000)*SEQUENCE(1,16000))',
            A3: `=REPT("a",30000)&REPT("a",30000)`,
            A4: '=COUNTIF(B:XFD,"x")',
            A5: '=SEARCH("*"&REPT("a",100)&"b",REPT("a",32767))',
          },
        },
        { names },
      ),
    );

    expect(getValues(calculator, 'A1', 'A3', 'A4', 'A5')).toEqual([
      2 ** 39,
      error('#VALUE!'),
      0,
      error('#VALUE!'),
    ]);
    expect(getValues(calculator, 'A2')).toEqual([error('#NAME?')]);
    expect(performance.now() - start).toBeLessThan(5000);
  });
});
