import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type KnownPivot } from '../pivots/areas';
import { setDateUnits } from '../pivots/setDateUnits';
import { type DateUnit, type PivotDefinition } from '../types/PivotTable';

describe('pivotActions', () => {
  let app: Awaited<ReturnType<typeof loadApp>>;

  /** The store needs a page as soon as it is loaded, and starts with an empty file. */
  async function loadApp() {
    vi.stubGlobal('window', { addEventListener: vi.fn<() => void>() });
    vi.stubGlobal('document', {
      addEventListener: vi.fn<() => void>(),
      createElement: () => ({ getContext: () => null }),
    });

    return {
      ...(await import('../file/readFile')),
      ...(await import('../file/writeFile')),
      ...(await import('./calculator')),
      ...(await import('./cellActions')),
      ...(await import('./clipboardActions')),
      ...(await import('./documentActions')),
      ...(await import('./editingActions')),
      ...(await import('./getDisplay')),
      ...(await import('./pivotActions')),
      ...(await import('./sheetActions')),
      ...(await import('./useSheetStore')),
    };
  }

  function change(changes: Partial<PivotDefinition>): void {
    const pivot = getPivot();

    app.changePivot(pivot, { ...pivot.definition, ...changes });
  }

  function getDocument() {
    return app.useSheetStore.getState().history.present;
  }

  function getMessage(): string | undefined {
    return app.useSheetStore.getState().message;
  }

  function getPivot(): KnownPivot {
    return getDocument().workbook.pivots?.at(0) as KnownPivot;
  }

  /** What its file has to give back. */
  function getSavedPivot() {
    const { definition, filterCount, lines, name, range } = getPivot();

    return {
      definition: {
        ...definition,
        dateGroups: definition.dateGroups.map(
          (group) => expect.objectContaining({ ...group }) as unknown,
        ),
        source: { range: expect.anything() as unknown },
      },
      filterCount,
      lines,
      name,
      range,
    };
  }

  /** Texts of the pivot table, a row by line. */
  function getTable(): string[] {
    const { workbook } = getDocument();
    const { range, sheetId } = getPivot();
    const sheet = workbook.sheets.find(({ id }) => id === sheetId);

    return Array.from({ length: range.bottom - range.top + 1 }, (_, row) =>
      Array.from({ length: range.right - range.left + 1 }, (_column, column) =>
        sheet
          ? app.getDisplay(workbook, sheet, {
              column: range.left + column,
              row: range.top + row,
            }).text
          : '',
      ).join('|'),
    );
  }

  /** Gathers the days, in rows. */
  function groupDays(units: readonly DateUnit[]): void {
    change({ rows: [{ name: 'Day' }] });
    change(setDateUnits(getPivot().definition, 'Day', units));
  }

  /** Opens the saved file again. */
  async function reopen(): Promise<KnownPivot> {
    const { file, workbook } = getDocument();
    const data = await app.writeFile(file, workbook, app.getValue);

    return (await app.readFile(data)).workbook.pivots?.at(0) as KnownPivot;
  }

  function type(address: string, text: string): boolean {
    app.goTo(address);
    app.startEditing(text);

    return app.commitEditing();
  }

  beforeEach(async () => {
    app = await loadApp();
    await app.openNewDocument();
    app.paste({
      html: '',
      text: [
        'Tea\tSize\tPrice\tDay',
        'Oolong\tBig\t10\t2024-05-02',
        'Sencha\tSmall\t4\t2024-05-01',
        'Oolong\tSmall\t6\t2024-05-01',
        'Sencha\tBig\t7\t2024-05-02',
      ].join('\n'),
    });
    app.goTo('B2');
    app.insertPivot();
  });

  it('makes a table on a new sheet, and undoes it', () => {
    expect(getTable()).toEqual([
      'Row Labels|Sum of Price',
      'Oolong|16',
      'Sencha|11',
      'Grand Total|27',
    ]);
    expect(getDocument().workbook.sheets.map(({ name }) => name)).toEqual([
      'Sheet1',
      'Pivot table',
    ]);
    app.undoLast();
    expect(getDocument().workbook.sheets).toHaveLength(1);
    expect(getDocument().workbook.pivots ?? []).toEqual([]);
  });

  it('follows its source, its new names and its lost columns', () => {
    type('Sheet1!C2', '20');
    type('Sheet1!A3', 'Assam');
    expect(getTable()).toEqual([
      'Row Labels|Sum of Price',
      'Assam|4',
      'Oolong|26',
      'Sencha|7',
      'Grand Total|37',
    ]);
    type('Sheet1!C1', 'Cost');
    expect(getTable()[0]).toBe('Row Labels|Sum of Cost');
    app.undoLast();
    expect(getTable()[0]).toBe('Row Labels|Sum of Price');

    app.goTo('Sheet1!A1');
    app.changeLines('column', 'delete');
    expect(getMessage()).toBeUndefined();
    expect(getTable()).toEqual(['Sum of Price', '37']);
  });

  it('shows groups, columns, several values and filters', () => {
    change({
      columns: [{ name: 'Size' }],
      filters: [{ name: 'Day' }],
      rows: [{ isDescending: true, name: 'Tea' }],
      values: [
        { calculation: 'average', format: '0.0', name: 'Price' },
        { calculation: 'count', format: 'General', name: 'Tea' },
      ],
    });
    expect(getPivot().range.top).toBe(2);
    expect(getTable()).toEqual([
      '|Column Labels|||||',
      '|Big||Small||Total Average of Price|Total Count of Tea',
      'Row Labels|Average of Price|Count of Tea|Average of Price|Count of Tea||',
      'Sencha|7.0|1|4.0|1|5.5|2',
      'Oolong|10.0|1|6.0|1|8.0|2',
      'Grand Total|8.5|2|5.0|2|6.8|4',
    ]);
    change({
      columns: [],
      filters: [{ name: 'Size', shown: ['ssmall'] }],
      rows: [{ name: 'Tea' }, { name: 'Day' }],
      values: [{ calculation: 'max', format: 'General', name: 'Price' }],
    });
    expect(
      getTable().map((line) => line.replace(/\d+\/\d+\/\d+/, 'day')),
    ).toEqual([
      'Row Labels|Max of Price',
      'Oolong|6',
      'day|6',
      'Sencha|4',
      'day|4',
      'Grand Total|6',
    ]);
  });

  it('groups dates, as long as their column has nothing else', () => {
    type('Sheet1!D2', '2023-05-31');
    groupDays(['months', 'years']);
    expect(getTable()).toEqual([
      'Row Labels|Sum of Price',
      '2023|10',
      'May|10',
      '2024|17',
      'May|17',
      'Grand Total|27',
    ]);

    type('Sheet1!D3', '2025-01-01');
    expect(getTable().slice(-3)).toEqual(['2025|4', 'Jan|4', 'Grand Total|27']);

    type('Sheet1!D1', 'Years');
    expect(getPivot().definition).toMatchObject({
      dateGroups: [{ name: 'Years' }, { column: 'Years', name: 'Years2' }],
      rows: [{ name: 'Years2' }, { name: 'Years' }],
    });

    type('Sheet1!D3', 'soon');
    expect(getMessage()).toContain('some of its cells are not dates');
    expect(getPivot().definition).toMatchObject({
      dateGroups: [],
      rows: [{ name: 'Years' }],
    });
    app.undoLast();
    expect(getTable()[1]).toBe('2023|10');
    app.redoLast();
    expect(getTable()).toContain('soon|4');
  });

  it('gives its labels the look of their new place', () => {
    const getLabelStyles = () => {
      const { workbook } = getDocument();
      const { range, sheetId } = getPivot();
      const sheet = workbook.sheets.find(({ id }) => id === sheetId);

      return [1, 2].map((row) => {
        const { styleIndex = 0 } =
          sheet?.rows.get(range.top + row)?.cells.get(range.left) ?? {};
        return workbook.styles[styleIndex].indent;
      });
    };

    groupDays(['months']);
    expect(getTable()[1]).toBe('May|27');
    groupDays([]);
    expect(getTable()[1]).toMatch(/^5.1.*10$/);

    change({ rows: [{ name: 'Day' }, { name: 'Tea' }] });
    expect(getLabelStyles()).toEqual([undefined, 1]);
    change({ layout: 'tabular' });
    expect(getTable()[1]).toMatch(/^5.1.*Oolong/);
    expect(getLabelStyles()).toEqual([undefined, undefined]);

    change({ filters: [{ name: 'Day' }], rows: [{ name: 'Tea' }] });
    change({ filters: [{ name: 'Day', shown: ['n45413'] }] });
    const { workbook } = getDocument();
    const { range, sheetId } = getPivot();
    const sheet = workbook.sheets.find(({ id }) => id === sheetId);
    expect(
      sheet &&
        app.getDisplay(workbook, sheet, {
          column: range.left + 1,
          row: range.top - 2,
        }).text,
    ).toMatch(/^5.1/);
  });

  it('takes the names that are typed over its own ones', () => {
    expect(type("'Pivot table'!A3", 'Teas')).toBe(true);
    expect(type("'Pivot table'!B3", 'Total price')).toBe(true);
    expect(getTable()[0]).toBe('Teas|Total price');
    expect(getPivot().definition.values[0].caption).toBe('Total price');

    expect(type("'Pivot table'!B3", 'size')).toBe(false);
    expect(getMessage()).toContain('already the name of another field');
    app.cancelEditing();

    app.goTo("'Pivot table'!B3");
    app.startEditing('');
    app.commitEditing();
    expect(getTable()[0]).toBe('Teas|Sum of Price');
    app.undoLast();
    expect(getTable()[0]).toBe('Teas|Total price');

    // A new column takes its name back
    type('Sheet1!B1', 'Total price');
    expect(getTable()[0]).toBe('Teas|Sum of Price');
  });

  it('protects its cells and its source', () => {
    expect(type("'Pivot table'!B4", '1')).toBe(true);
    expect(getMessage()).toContain('calculated from its source');

    app.goTo("'Pivot table'!A4:B4");
    app.clearSelection();
    expect(getMessage()).toContain('calculated from its source');
    app.changeLines('row', 'insertBefore');
    expect(getMessage()).toContain('inside a pivot table');
    app.deleteSheet(getDocument().workbook.sheets[0].id);
    expect(getMessage()).toContain('source of a pivot table');
    expect(getTable()).toHaveLength(4);

    app.goTo("'Pivot table'!A3:B6");
    app.clearSelection();
    expect(getDocument().workbook.pivots).toEqual([]);
  });

  it('moves with its rows and its sheet', () => {
    app.goTo("'Pivot table'!A1");
    app.changeLines('row', 'insertBefore');
    expect(getPivot().range).toEqual({ bottom: 6, left: 0, right: 1, top: 3 });

    app.goTo('Sheet1!A3');
    app.changeLines('row', 'insertBefore');
    type('Sheet1!A3', 'Assam');
    type('Sheet1!C3', '5');
    expect(getTable()[1]).toBe('Assam|5');

    app.duplicateSheet(getPivot().sheetId);
    type('Sheet1!C3', '8');
    expect(
      getDocument().workbook.pivots?.map(({ sheetId }) => sheetId),
    ).toHaveLength(2);
    expect(
      app.getValue(getDocument().workbook.pivots?.[1].sheetId ?? '', {
        column: 1,
        row: 4,
      }),
    ).toBe(8);
  });

  it('is the same in the saved file', async () => {
    change({
      columns: [{ name: 'Size' }],
      filters: [{ name: 'Day' }, { name: 'Price', shown: ['n4', 'n6'] }],
      rows: [{ isDescending: true, name: 'Tea' }],
    });
    expect(await reopen()).toMatchObject(getSavedPivot());
  });

  it.each(['compact', 'outline', 'tabular'] as const)(
    'keeps its %s layout, its names, its totals and its groups in the file',
    async (layout) => {
      type('Sheet1!D2', '');
      groupDays(['years', 'quarters', 'days']);
      const [years, quarters, days] = getPivot().definition.rows;
      change({
        columns: [{ caption: 'Pot', name: 'Size' }],
        hasGrandColumn: false,
        hasGrandRow: false,
        layout,
        rows: [
          { ...years, caption: 'Year' },
          { ...quarters, hasNoSubtotals: true, isDescending: true },
          { ...days, shown: ['n0', 'n122'] },
        ],
        values: [
          { calculation: 'max', caption: 'Best', format: '0.0', name: 'Price' },
          { calculation: 'count', format: 'General', name: 'Day' },
        ],
      });
      app.rename(getPivot(), { text: 'rows' }, 'Sold');
      expect(getMessage()).toBeUndefined();
      expect(await reopen()).toMatchObject(getSavedPivot());

      // Without a group in the table, the file still has it
      change({ rows: [{ name: 'Tea' }] });
      expect(await reopen()).toMatchObject(getSavedPivot());
    },
  );
});
