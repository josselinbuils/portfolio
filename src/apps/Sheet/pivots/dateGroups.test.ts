import { describe, expect, it } from 'vitest';

import { type DateUnit, type PivotDefinition } from '../types/PivotTable';
import { type CellValue } from '../types/Workbook';
import { CAPTIONS } from './captions';
import { addDateGroups, hasOnlyDates } from './dateGroups';
import { getItemKey } from './helpers/items';
import { type OpenedSource, type SourceColumn } from './openSource';
import { setDateUnits } from './setDateUnits';

describe('dateGroups', () => {
  /** The 31st of December 2023, the 29th of February 2024, then the 1st of March 2025. */
  const DATES = [45291, 45351, 45717];

  function createColumn(
    values: readonly (CellValue | undefined)[],
  ): SourceColumn {
    return {
      format: 'mm-dd-yy',
      isDate: true,
      items: new Map(values.map((value) => [getItemKey(value), value])),
      keys: values.map(getItemKey),
      name: 'Day',
      values,
    };
  }

  function createDefinition(
    changes: Partial<PivotDefinition> = {},
  ): PivotDefinition {
    return {
      captions: CAPTIONS,
      columnNames: ['Day', 'Tea'],
      columns: [],
      dateGroups: [],
      filters: [],
      hasGrandColumn: true,
      hasGrandRow: true,
      layout: 'compact',
      rows: [{ name: 'Day' }],
      source: { name: 'Sales' },
      values: [],
      ...changes,
    };
  }

  /** Labels of each date, then the ones that no date has. */
  function group(
    values: readonly (CellValue | undefined)[],
    units: readonly DateUnit[],
  ) {
    const column = createColumn(values);
    const source: OpenedSource = {
      names: ['Day', 'Tea'],
      readColumn: (name) => (name === 'Day' ? column : undefined),
      recordCount: values.length,
    };
    const { names, readColumn } = addDateGroups(
      source,
      setDateUnits(createDefinition(), 'Day', units),
      false,
    );

    return Object.fromEntries(
      names.flatMap((name) => {
        const { group: { labels } = {}, keys } = readColumn(name) ?? {};

        return labels && keys
          ? [[name, keys.map((key) => labels.get(key))]]
          : [];
      }),
    );
  }

  it('gathers dates by unit, each year apart', () => {
    expect(group(DATES, ['months', 'years', 'quarters'])).toEqual({
      Day: ['Dec', 'Feb', 'Mar'],
      Quarters: ['Qtr4', 'Qtr1', 'Qtr1'],
      Years: ['2023', '2024', '2025'],
    });
    expect(group(DATES, ['days'])).toEqual({
      Day: ['31-Dec', '29-Feb', '1-Mar'],
    });
  });

  it('puts the empty cells before the first date, as Excel does', () => {
    const { Day, Years } = group([...DATES, undefined], ['months', 'years']);

    expect(Day[3]).toBe('(blank)');
    expect(Years[3]).toMatch(/^<.*2023/);
  });

  it('only accepts dates and empty cells', () => {
    expect(hasOnlyDates(createColumn([...DATES, undefined]))).toBe(true);
    expect(hasOnlyDates(createColumn([...DATES, 'soon']))).toBe(false);
    expect(hasOnlyDates(createColumn([...DATES, -5]))).toBe(false);
  });

  it('changes the units of a field, whose groups can be in other zones', () => {
    const byYear = setDateUnits(
      createDefinition({
        rows: [
          { name: 'Tea' },
          { caption: 'Sold on', name: 'Day', shown: ['n45291'] },
        ],
      }),
      'Day',
      ['years', 'months'],
    );

    expect(byYear.rows).toEqual([
      { name: 'Tea' },
      { name: 'Years' },
      { caption: 'Sold on', name: 'Day' },
    ]);
    expect(byYear.dateGroups).toEqual([
      { column: 'Day', name: 'Day', unit: 'months' },
      { column: 'Day', name: 'Years', unit: 'years' },
    ]);

    const across = {
      ...byYear,
      columns: [{ isDescending: true, name: 'Years' }],
      rows: [{ caption: 'Month', name: 'Day' }],
    };
    const byDay = setDateUnits(across, 'Day', ['days', 'months', 'years']);

    expect(byDay.columns).toEqual(across.columns);
    expect(byDay.rows).toEqual([
      { caption: 'Month', name: 'Months' },
      { name: 'Day' },
    ]);
    // The finest unit left takes the place of the dates
    expect(setDateUnits(across, 'Day', ['years'])).toMatchObject({
      columns: [{ isDescending: true, name: 'Day' }],
      dateGroups: [{ column: 'Day', name: 'Day', unit: 'years' }],
      rows: [],
    });
    expect(setDateUnits(across, 'Day', [])).toMatchObject({
      columns: [],
      dateGroups: [],
      rows: [{ caption: 'Month', name: 'Day' }],
    });
  });

  it('keeps the dates under their groups when the file does', () => {
    const definition = createDefinition({
      dateGroups: [
        { column: 'Day', name: 'Months (Day)', unit: 'months' },
        { column: 'Day', name: 'Years (Day)', unit: 'years' },
      ],
      rows: [
        { name: 'Years (Day)' },
        { name: 'Months (Day)' },
        { name: 'Day' },
      ],
    });

    expect(setDateUnits(definition, 'Day', ['years'])).toMatchObject({
      dateGroups: [{ column: 'Day', name: 'Years (Day)', unit: 'years' }],
      rows: [{ name: 'Years (Day)' }, { name: 'Day' }],
    });
    expect(setDateUnits(definition, 'Day', []).rows).toEqual([{ name: 'Day' }]);
  });
});
