import { describe, expect, it } from 'vitest';

import {
  getAddress,
  getColumnName,
  parseAddress,
  quoteSheetName,
} from './addresses';

describe('addresses', () => {
  it('names the columns', () => {
    expect([0, 25, 26, 701, 702, 16_383].map(getColumnName)).toEqual([
      'A',
      'Z',
      'AA',
      'ZZ',
      'AAA',
      'XFD',
    ]);
  });

  it('goes from a position to its address and back', () => {
    expect(getAddress({ column: 27, row: 11 })).toBe('AB12');
    expect(parseAddress('$AB$12')).toEqual({ column: 27, row: 11 });
    expect(['XFE1', 'A0', 'A1048577', 'A1:B2'].map(parseAddress)).toEqual(
      Array(4).fill(undefined),
    );
  });

  it('puts quotes around the names of sheets that need them', () => {
    expect(['Été_2', "It's", 'A1', 'My sheet'].map(quoteSheetName)).toEqual([
      'Été_2',
      "'It''s'",
      "'A1'",
      "'My sheet'",
    ]);
  });
});
