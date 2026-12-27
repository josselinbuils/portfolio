import { describe, expect, it } from 'vitest';

import { type PivotDefinition } from '../types/PivotTable';
import { CAPTIONS } from './captions';
import {
  addField,
  getFirstFields,
  moveField,
  setCalculation,
} from './changeFields';
import { type OpenedSource, type SourceColumn } from './openSource';

describe('changeFields', () => {
  const values = {
    City: ['Rome', 'Rome', 'Oslo'],
    Id: [1, 2, 3],
    Price: [4.5, 6, 6],
  };
  const source: OpenedSource = {
    names: Object.keys(values),
    readColumn: (name): SourceColumn | undefined => {
      const column = Object.entries(values).find(([key]) => key === name)?.[1];

      return (
        column && {
          format: '0.00',
          isDate: false,
          items: new Map(column.map((value) => [String(value), value])),
          keys: column.map(String),
          name,
          values: column,
        }
      );
    },
    recordCount: 3,
  };
  const definition: PivotDefinition = {
    captions: CAPTIONS,
    columnNames: source.names,
    columns: [],
    dateGroups: [],
    filters: [],
    hasGrandColumn: true,
    hasGrandRow: true,
    layout: 'compact',
    rows: [{ name: 'City' }, { name: 'Id' }],
    source: { name: 'Trips' },
    values: [{ calculation: 'sum', format: '0.00', name: 'Price' }],
  };

  it('starts with what is worth a group and a sum', () => {
    expect(getFirstFields(source)).toEqual({
      rows: [{ name: 'City' }],
      values: [{ calculation: 'sum', format: '0.00', name: 'Price' }],
    });
  });

  it('puts fields in order, and makes the groups of a column once', () => {
    const last = moveField(
      definition,
      { index: 0, zone: 'rows' },
      { index: 2, zone: 'rows' },
      source,
    );

    expect(last.rows).toEqual([{ name: 'Id' }, { name: 'City' }]);
    expect(
      addField(definition, { index: 0, zone: 'columns' }, source, {
        name: 'City',
      }),
    ).toMatchObject({ columns: [{ name: 'City' }], rows: [{ name: 'Id' }] });
  });

  it('changes a field into a value, and its format with its calculation', () => {
    const newDefinition = moveField(
      definition,
      { index: 0, zone: 'rows' },
      { index: 1, zone: 'values' },
      source,
    );

    expect(newDefinition.rows).toEqual([{ name: 'Id' }]);
    expect(newDefinition.values[1]).toEqual({
      calculation: 'count',
      format: 'General',
      name: 'City',
    });
    expect(
      setCalculation(definition, 0, 'average', source).values[0],
    ).toMatchObject({ calculation: 'average', format: '0.00' });
  });
});
