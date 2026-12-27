import { describe, expect, it } from 'vitest';

import { type PivotDefinition } from '../types/PivotTable';
import { CAPTIONS, getValueCaptions } from './captions';
import { setCaption } from './setCaption';

describe('setCaption', () => {
  const definition: PivotDefinition = {
    captions: CAPTIONS,
    columnNames: ['Tea', 'Size', 'Price'],
    columns: [],
    dateGroups: [],
    filters: [],
    hasGrandColumn: true,
    hasGrandRow: true,
    layout: 'compact',
    rows: [{ name: 'Tea' }, { caption: 'Pot', name: 'Size' }],
    source: { name: 'Sales' },
    values: [
      { calculation: 'sum', format: '0', name: 'Price' },
      { calculation: 'max', caption: 'Best', format: '0', name: 'Price' },
    ],
  };
  const tea = { index: 0, zone: 'rows' } as const;
  const total = { index: 0, zone: 'values' } as const;

  it('names fields, and gives their usual name back', () => {
    const named = setCaption(definition, tea, 'Leaf');

    expect(named.rows[0]).toEqual({ caption: 'Leaf', name: 'Tea' });
    expect(setCaption(named, tea, ' ').rows[0]).toEqual({ name: 'Tea' });
    expect(setCaption(named, tea, 'Tea').rows[0]).toEqual({ name: 'Tea' });
    expect(
      setCaption(definition, total, 'Sum of Price').values[0],
    ).toStrictEqual(definition.values[0]);
  });

  it('refuses the name of another field', () => {
    for (const name of ['size', 'POT', 'Best', 'Sum of Price']) {
      expect(() => setCaption(definition, tea, name)).toThrow(
        'already the name of another field',
      );
    }
    // Excel wants another name than the one of the column, even with a space
    expect(() => setCaption(definition, total, 'Price')).toThrow('already');
    expect(setCaption(definition, total, 'Price ').values[0].caption).toBe(
      'Price ',
    );
  });

  it('gives a new value a name that no field has', () => {
    const named = setCaption(definition, tea, 'Min of Price');

    expect(
      getValueCaptions({
        ...named,
        values: [{ calculation: 'min', format: '0', name: 'Price' }],
      }),
    ).toEqual(['Min of Price2']);
  });

  it('names the texts of the table', () => {
    const named = setCaption(definition, { text: 'rows' }, 'Teas');

    expect(named.captions.rows).toBe('Teas');
    expect(named.ownCaptions).toEqual({ rows: 'Teas' });
    expect(setCaption(named, { text: 'rows' }, '')).toMatchObject({
      captions: { rows: 'Row Labels' },
      ownCaptions: {},
    });
  });
});
