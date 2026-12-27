import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type ConditionalRule } from '../types/ConditionalFormat';
import { type FilterOperator } from '../types/Filter';
import { type ValidationRule } from '../types/Validation';
import { getRangesText } from './utils/rangesText';

describe('cellActions', () => {
  let app: Awaited<ReturnType<typeof loadApp>>;

  /** The store needs a page as soon as it is loaded, and starts with an empty file. */
  async function loadApp() {
    vi.stubGlobal('window', { addEventListener: vi.fn<() => void>() });
    vi.stubGlobal('document', {
      addEventListener: vi.fn<() => void>(),
      createElement: () => ({ getContext: () => null }),
    });

    return {
      ...(await import('./cellActions')),
      ...(await import('./clipboardActions')),
      ...(await import('./documentActions')),
      ...(await import('./editingActions')),
      ...(await import('./filterActions')),
      ...(await import('./ruleActions')),
      ...(await import('./conditionalLooks')),
      ...(await import('./getDisplay')),
      ...(await import('./selectionActions')),
      ...(await import('./sheetActions')),
      ...(await import('./useSheetStore')),
      ...(await import('./utils/cells')),
      ...(await import('./validations')),
    };
  }

  function getSheetState() {
    const state = app.useSheetStore.getState();

    return {
      sheet: app.getActiveSheet(state),
      state,
      workbook: state.history.present.workbook,
    };
  }

  function getText(column: number, row: number): string {
    const { sheet, workbook } = getSheetState();

    return app.getDisplay(workbook, sheet, { column, row }).text;
  }

  function getStyle(column: number, row: number) {
    const { sheet, workbook } = getSheetState();

    return workbook.styles[app.getStyleIndex(sheet, { column, row })];
  }

  /** Texts of the first rows of a column. */
  function getColumn(column: number, count: number): string[] {
    return Array.from({ length: count }, (_, row) => getText(column, row));
  }

  /** From addresses such as A1:B2. */
  function selectCells(address: string): void {
    expect(app.goTo(address)).toBe(true);
  }

  /** Copies or cuts cells, then pastes them. */
  function transfer(from: string, to: string, isCut = false): void {
    selectCells(from);
    const { text = '' } = app.copySelection(isCut) ?? {};
    selectCells(to);
    app.paste({ html: '', text });
  }

  /** Opens an empty document, then fills it from rows of texts. */
  async function fillSheet(...rows: string[]): Promise<void> {
    await app.openNewDocument();
    app.paste({
      html: '',
      text: rows.map((row) => row.replaceAll('|', '\t')).join('\n'),
    });
  }

  function typeInColumn(row: number, text: string): boolean {
    app.select({ column: 0, row });
    app.startEditing(text);

    return app.commitEditing();
  }

  beforeEach(async () => {
    app = await loadApp();
  });

  it('calculates what is typed, and undoes it', () => {
    typeInColumn(0, '2');
    typeInColumn(1, '3');
    typeInColumn(2, '=SUM(A1:A2)');
    expect(getText(0, 2)).toBe('5');

    typeInColumn(0, '10%');
    expect([getText(0, 0), getText(0, 2)]).toEqual(['10%', '3.1']);

    app.undoLast();
    expect([getText(0, 0), getText(0, 2)]).toEqual(['2', '5']);
  });

  it('leaves a wrong formula to be corrected', () => {
    expect(typeInColumn(2, '=SUM(A1')).toBe(true);
    expect(typeInColumn(2, '=1+*')).toBe(false);
    expect(getSheetState().state.editing?.text).toBe('=1+*');

    app.cancelEditing();
    expect(getText(0, 2)).toBe('2');
  });

  it('removes the borders that the next cells have on the same lines', () => {
    const border = { color: '#000000', kind: 'solid', width: 1 } as const;

    app.select({ column: 1, row: 1 });
    app.setBorders('all', border);
    app.select({ column: 1, row: 2 });
    app.setBorders('none', border);

    expect(getStyle(1, 1).borderBottom).toBeUndefined();
    expect(getStyle(1, 1).borderTop).toBeDefined();
  });

  it('filters a list, sorts it and shows it all again', async () => {
    const getFilter = () => {
      const filter = app.getActiveFilter();

      if (!filter) {
        throw new Error('No filter');
      }
      return filter;
    };
    const getVisibleNames = () =>
      Array.from({ length: 6 }, (_, row) => row)
        .filter((row) => !getSheetState().sheet.rows.get(row)?.isHidden)
        .map((row) => getText(0, row));
    const filterBy = (
      operator: FilterOperator,
      value: string,
      column = 0,
    ): void => {
      app.setCriterion(getFilter(), column, {
        comparisons: [{ operator, value }],
        needsAll: false,
        type: 'comparisons',
      });
    };

    await fillSheet('Name|Count', 'pear|10', 'Fig|2', '|30', 'apple|4');
    selectCells('B3');
    app.toggleFilter();
    expect(getFilter().range).toEqual({ bottom: 4, left: 0, right: 1, top: 0 });
    expect(getSheetState().workbook.names).toMatchObject([
      { formula: 'Sheet1!$A$1:$B$5', name: '_xlnm._FilterDatabase' },
    ]);

    filterBy('equal', '*p*');
    expect(getVisibleNames()).toEqual(['Name', 'pear', 'apple', '']);
    filterBy('greaterThanOrEqual', '10', 1);
    expect(getVisibleNames()).toEqual(['Name', 'pear', '']);
    filterBy('equal', '');
    expect(getVisibleNames()).toEqual(['Name', '', '']);
    app.setCriterion(getFilter(), 0, undefined);
    expect(getVisibleNames()).toEqual(['Name', 'pear', '', '']);

    app.sortList(getFilter(), 1, true);
    expect(getVisibleNames()).toEqual(['Name', '', 'pear', '']);
    app.undoLast();

    // With the rows added since then
    app.select({ column: 1, row: 5 });
    app.startEditing('50');
    app.commitEditing();
    app.setCriterion(getFilter(), 1, {
      dates: [],
      hasBlanks: false,
      texts: ['2', '50'],
      type: 'values',
    });
    expect(getFilter().range.bottom).toBe(5);
    expect(getVisibleNames()).toEqual(['Name', 'Fig', '']);

    // A column that is removed takes its criterion with it
    selectCells('B1');
    app.changeLines('column', 'delete');
    selectCells('A1');
    expect(getFilter().columns.size).toBe(0);
    expect(getVisibleNames()).toHaveLength(6);
    app.undoLast();

    selectCells('A1');
    app.toggleFilter();
    expect(app.getActiveFilter()).toBeUndefined();
    expect(getVisibleNames()).toHaveLength(6);
    expect(getSheetState().workbook.names).toEqual([]);
  });

  it('keeps the rows that a filter hides', async () => {
    const fillList = async () => {
      await fillSheet('Name|Count', 'pear|1', 'fig|2', 'kiwi|3', 'apple|4');
      const { sheet, workbook } = getSheetState();
      app.commitWorkbook({
        ...workbook,
        sheets: [
          {
            ...sheet,
            filter: {
              columns: new Map([[0, { criterion: { type: 'unknown' } }]]),
              range: { bottom: 4, left: 0, right: 1, top: 0 },
            },
          },
        ],
      });
      selectCells('A3:A4');
      app.setLinesHidden('row', true);
      selectCells('A2:A5');
    };

    await fillList();
    app.clearSelection();
    expect(getColumn(0, 5)).toEqual(['Name', '', 'fig', 'kiwi', '']);

    await fillList();
    selectCells('A2:B5');
    app.sortSelection(false);
    expect(getColumn(0, 5)).toEqual(['Name', 'apple', 'fig', 'kiwi', 'pear']);
    expect(getColumn(1, 5)).toEqual(['Count', '4', '2', '3', '1']);

    await fillList();
    app.changeLines('row', 'delete');
    expect(getColumn(0, 4)).toEqual(['Name', 'fig', 'kiwi', '']);

    await fillList();
    transfer('B1', 'A2:A5');
    expect(getColumn(0, 5)).toEqual(['Name', 'Count', 'fig', 'kiwi', 'Count']);
  });

  /** Sets the only rule of the sheet. */
  function setRule(address: string, rule: ConditionalRule): void {
    selectCells(address);
    const { ranges } = app.getSelection(app.useSheetStore.getState());
    app.changeFormats(() => [{ ranges, rule }]);
  }

  /** Addresses of the cells that the rules highlight, in the first rows and columns. */
  function getHighlights(): string[] {
    const { sheet, workbook } = getSheetState();

    return Array.from({ length: 8 }, (_row, row) =>
      ['A', 'B', 'C', 'D'].flatMap((name, column) =>
        app.getConditionalLook(workbook, sheet, { column, row }).style?.fill
          ? `${name}${row + 1}`
          : [],
      ),
    ).flat();
  }

  it('highlights the cells that meet the rules', async () => {
    const style = { fill: '#ff0000' };
    await fillSheet('1|tea', '2|Tea', '3|jam', '4|green tea', '|');

    setRule('A1:A4', {
      formulas: ['2', '3'],
      operator: 'between',
      style,
      type: 'comparison',
    });
    expect(getHighlights()).toEqual(['A2', 'A3']);

    setRule('A1:B4', { isUnique: false, style, type: 'duplicates' });
    expect(getHighlights()).toEqual(['B1', 'B2']);

    setRule('B1:B5', { isUnique: true, style, type: 'duplicates' });
    expect(getHighlights()).toEqual(['B3', 'B4']);

    setRule('A1:B5', {
      count: 50,
      isBottom: false,
      isPercent: true,
      style,
      type: 'rank',
    });
    expect(getHighlights()).toEqual(['A3', 'A4']);

    setRule('B1:B5', {
      operator: 'endsWith',
      style,
      text: 'tea',
      type: 'text',
    });
    expect(getHighlights()).toEqual(['B1', 'B2', 'B4']);
  });

  it('moves the rules with the cells', async () => {
    const getRules = () =>
      getSheetState().sheet.conditionalFormats.map(({ ranges, rule }) => [
        getRangesText(ranges),
        rule.type === 'formula' ? rule.formula : rule.type,
      ]);
    await fillSheet('1|2', '2|1', '3|4', '4|3');
    const setFormula = () =>
      setRule('A1:A4', {
        formula: 'A1>B1',
        style: { fill: '#ff0000' },
        type: 'formula',
      });
    setFormula();
    expect(getHighlights()).toEqual(['A2', 'A4']);

    // The same rule for the cells around
    transfer('A2', 'A5:A6');
    expect(getRules()).toEqual([['A1:A6', 'A1>B1']]);
    transfer('C1', 'A1');
    expect(getRules()).toEqual([['A2:A6', 'A2>B2']]);

    // A part of its cells, then all of them, with what they refer to
    setFormula();
    transfer('A1:A2', 'D1', true);
    expect(getRules()).toEqual([['A3:A4, D1:D2', 'A3>B3']]);
    setFormula();
    transfer('A1:A4', 'C3', true);
    expect(getRules()).toEqual([['C3:C6', 'C3>B1']]);

    // In another sheet
    setFormula();
    const { id, name } = getSheetState().sheet;
    app.addSheet();
    const { id: newId } = getSheetState().sheet;
    app.activateSheet(id);
    selectCells('A3:A4');
    const { text = '' } = app.copySelection(true) ?? {};
    app.activateSheet(newId);
    app.paste({ html: '', text });
    expect(getRules()).toEqual([['A1:A2', `A1>${name}!B3`]]);
    app.activateSheet(id);
    expect(getRules()).toEqual([['A1:A2', 'A1>B1']]);
  });

  /** Sets what can be typed in some cells. */
  function setValidation(address: string, rule: Partial<ValidationRule>): void {
    selectCells(address);
    const { ranges } = app.getSelection(app.useSheetStore.getState());
    app.changeValidations((validations) => [
      ...validations,
      {
        ranges,
        rule: {
          formulas: [],
          hasArrow: true,
          isStrict: true,
          operator: 'between',
          type: 'list',
          ...rule,
        },
      },
    ]);
  }

  it('only accepts the values of a list', async () => {
    await fillSheet('|||Tea', '|||Jam', '|||3/9/2024');
    setValidation('A1:A5', { formulas: ['$D$1:$D$9'] });
    const getItems = () => {
      const { sheet, workbook } = getSheetState();

      return app
        .getListItems(workbook, sheet, { column: 0, row: 1 })
        ?.map(({ text }) => text);
    };
    expect(getItems()).toEqual(['Tea', 'Jam', '3/9/2024']);

    // As the list writes it
    expect(typeInColumn(1, 'tea')).toBe(true);
    expect(getText(0, 1)).toBe('Tea');
    expect(typeInColumn(1, '3/9/2024')).toBe(true);
    expect(getText(0, 1)).toBe('3/9/2024');

    expect(typeInColumn(1, 'milk')).toBe(false);
    expect(getSheetState().state.message).toBe(
      'Choose one of the values of the list.',
    );
    app.cancelEditing();
    expect(getText(0, 1)).toBe('3/9/2024');

    // The list goes with the copied cells
    transfer('A1', 'B1');
    app.select({ column: 1, row: 0 });
    app.startEditing('milk');
    expect(app.commitEditing()).toBe(false);
    app.cancelEditing();
    expect(
      getSheetState().sheet.validations.map(({ ranges }) =>
        getRangesText(ranges),
      ),
    ).toEqual(['A1:A5, B1']);

    setValidation('A6', { formulas: ['"1,2.5"'], isStrict: false });
    expect(typeInColumn(5, '2.5')).toBe(true);
    expect(typeInColumn(5, '4')).toBe(true);
  });

  it('applies the other validations of a file', async () => {
    await fillSheet('5|10');
    setValidation('A2:A9', {
      formulas: ['$A$1', 'B1'],
      type: 'whole',
    });
    expect(typeInColumn(1, '7')).toBe(true);
    expect(typeInColumn(1, '7.5')).toBe(false);
    app.cancelEditing();
    expect(typeInColumn(1, '=A1+20')).toBe(false);
    expect(getSheetState().state.message).toBe(
      'Type a whole number between 5 and 10.',
    );
    app.cancelEditing();
    expect(getText(0, 1)).toBe('7');

    setValidation('A10', {
      error: 'Too long.',
      formulas: ['3'],
      operator: 'lessThanOrEqual',
      type: 'textLength',
    });
    expect(typeInColumn(9, 'abcd')).toBe(false);
    expect(getSheetState().state.message).toBe('Too long.');
    app.cancelEditing();

    setValidation('A11:A12', {
      formulas: ['COUNTIF($A$11:$A$12,A11)=1'],
      type: 'custom',
    });
    expect(typeInColumn(10, 'x')).toBe(true);
    expect(typeInColumn(11, 'x')).toBe(false);
    app.cancelEditing();
    expect(typeInColumn(11, 'y')).toBe(true);
  });

  it('keeps a single step for the changes of a form', async () => {
    await fillSheet('1');
    const editLive = app.createLiveEdit();
    const addRule = (count: number) =>
      app.changeFormats(
        (formats) => [
          {
            ranges: [{ bottom: 0, left: 0, right: 0, top: 0 }],
            rule: {
              count,
              isBottom: false,
              isPercent: false,
              style: {},
              type: 'rank',
            },
          },
          ...formats,
        ],
        editLive,
      );
    addRule(1);
    addRule(2);
    expect(getSheetState().sheet.conditionalFormats).toHaveLength(1);
    app.undoLast();
    expect(getSheetState().sheet.conditionalFormats).toHaveLength(0);
    expect(getText(0, 0)).toBe('1');
  });

  it('keeps the titles of a list first', async () => {
    await fillSheet('Name|Age', 'Tom|31', 'Ana|28', 'Zoe|45');
    selectCells('A3');
    app.sortSelection(false);
    expect(getColumn(0, 4)).toEqual(['Name', 'Ana', 'Tom', 'Zoe']);

    await fillSheet('Tom|Paris', 'Ana|Rome');
    app.sortSelection(false);
    expect(getColumn(0, 2)).toEqual(['Ana', 'Tom']);
  });

  it('pastes the cells as they were when they were copied', async () => {
    await fillSheet('one', 'two', '=A2&"!"');
    selectCells('A2:A3');
    const { text = '' } = app.copySelection(false) ?? {};
    typeInColumn(1, 'changed');
    selectCells('A1');
    app.changeLines('row', 'insertBefore');
    selectCells('C1');
    app.paste({ html: '', text });
    expect(getColumn(2, 2)).toEqual(['two', 'two!']);

    selectCells('E1');
    app.paste({ html: '', text }, { isValuesOnly: true });
    expect(getColumn(4, 2)).toEqual(['two', 'two!']);
  });

  it('calculates with all the values of the ranges, also once copied', async () => {
    await fillSheet('1|10', '2|20', '3|30', '|', '=SUM(A1:A3*B1:B3)');
    expect(getText(0, 4)).toBe('140');

    transfer('A5', 'A6');
    expect(getText(0, 5)).toBe('130');

    // The cells filled by a formula come from the copy of the formula
    selectCells('C1');
    app.startEditing('=A1:A3*2');
    app.commitEditing();
    transfer('C1:C3', 'D1');
    expect(getColumn(3, 3)).toEqual(['20', '40', '60']);
    typeInColumn(0, '5');
    expect(getColumn(2, 3)).toEqual(['10', '4', '6']);
  });

  it('refuses the changes that would damage the sheet', async () => {
    await fillSheet('Tea|Price', 'mint|1', 'rooibos|2', '1', '2');
    const { sheet, workbook } = getSheetState();
    app.commitWorkbook({
      ...workbook,
      sheets: [
        app.setCells(sheet, [
          {
            cell: {
              arrayRange: { bottom: 5, left: 3, right: 3, top: 3 },
              formula: 'ROW(1:3)',
              styleIndex: 0,
            },
            position: { column: 3, row: 3 },
          },
        ]),
      ],
      tables: [
        {
          columns: ['Tea', 'Price'],
          hasTotals: false,
          name: 'Teas',
          range: { bottom: 2, left: 0, right: 1, top: 0 },
          sheetId: sheet.id,
        },
      ],
    });
    const getMessage = () => getSheetState().state.message;

    app.commitWorkbook({
      ...getSheetState().workbook,
      sheets: [
        {
          ...getSheetState().sheet,
          links: new Map([['H2', { isLarge: true, page: '' }]]),
        },
      ],
    });
    transfer('H2', 'F4', true);
    expect(getMessage()).toBe(
      'These cells cannot be moved or sorted, as their link covers too many cells.',
    );

    transfer('D4', 'F4', true);
    expect(getMessage()).toBe('A part of an array formula cannot be changed.');
    transfer('A1:B3', 'F4', true);
    expect(getMessage()).toBe('A whole table cannot be moved.');

    selectCells('F1:G1');
    app.toggleMerge();
    transfer('F1:G1', 'A2');
    expect(getMessage()).toBe('The cells of a table cannot be merged.');

    // No merge goes out of the sheet
    transfer('F1:G1', 'XFD1');
    expect(getSheetState().sheet.merges).toHaveLength(1);
  });

  it('moves and copies the notes and the links with their cells', async () => {
    await fillSheet('3|c', '1|a', '2|b');
    const { sheet, workbook } = getSheetState();
    const comment = { text: 'A note' };
    const link = { page: 'https://example.com/' };
    const getAttachments = () => {
      const { comments, links } = getSheetState().sheet;

      return [...comments, ...links];
    };
    app.commitWorkbook({
      ...workbook,
      sheets: [
        {
          ...sheet,
          comments: new Map([['A1', comment]]),
          links: new Map([['B2', link]]),
        },
      ],
    });

    selectCells('A1:B3');
    app.sortSelection(false);
    expect(getAttachments()).toEqual([
      ['A3', comment],
      ['B1', link],
    ]);

    transfer('A3:B3', 'A1', true);
    expect(getAttachments()).toEqual([['A1', comment]]);

    transfer('A1', 'D1:D2');
    expect(getAttachments().map(([address]) => address)).toEqual([
      'A1',
      'D1',
      'D2',
    ]);

    transfer('A2', 'D1');
    expect(getAttachments().map(([address]) => address)).toEqual(['A1', 'D2']);
  });

  it.each([
    'PI(1)',
    'SUM()',
    'COUNTIF({1,2},1)',
    'SUMIFS(A1:A2,A1:A2*1,1)',
    'Missing!A1',
    'SUM(Sheet1:Missing!A1)',
    'Nope[Price]',
    '[@Price]',
    "'[Book.xlsx]Sheet1'!A1",
    `LEN("${'a'.repeat(256)}")`,
    `1${'+1'.repeat(4096)}`,
  ])('refuses to type =%s', (formula) => {
    expect(typeInColumn(9, `=${formula}`)).toBe(false);
    app.cancelEditing();
  });

  it('copies nothing more than the name of a font', async () => {
    await app.openNewDocument();
    app.setStyle({ fontFamily: "Arial';background:url(//a.b)" });

    expect(app.copySelection(false)?.html).not.toMatch(/;background|url\(/);
  });

  it('edits a text as it is', async () => {
    await app.openNewDocument();
    app.setStyle({ format: '@' });
    typeInColumn(0, '00123');
    app.startEditing();
    expect(getSheetState().state.editing?.text).toBe('00123');
    app.cancelEditing();
  });

  it('fills the hours and the months', async () => {
    await fillSheet('10:30', '1/1/2024', '2/1/2024');
    app.fillRange(
      { bottom: 0, left: 0, right: 0, top: 0 },
      { bottom: 0, left: 0, right: 2, top: 0 },
    );
    app.fillRange(
      { bottom: 2, left: 0, right: 0, top: 1 },
      { bottom: 4, left: 0, right: 0, top: 1 },
    );

    expect(getText(2, 0)).toBe('12:30');
    expect(getColumn(0, 5).slice(3)).toEqual(['3/1/2024', '4/1/2024']);
  });

  it('commits what is typed before it opens another document', async () => {
    await app.openNewDocument();
    app.select({ column: 0, row: 0 });
    app.startEditing('typed');
    const first = app.openNewDocument();
    const second = app.openNewDocument();
    await Promise.all([first, second]);
    expect(getText(0, 0)).toBe('');

    app.undoLast();
    expect(getText(0, 0)).toBe('typed');
  });
});
