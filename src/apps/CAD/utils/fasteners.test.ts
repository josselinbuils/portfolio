import { describe, expect, it } from 'vitest';

import { getHeadSizes, getLengths, getPartName, isPartName } from './fasteners';

describe('fasteners', () => {
  it('gives the lengths that exist', () => {
    expect(getLengths('M3', 'cap')).toEqual([5, 6, 8, 10, 12, 16, 20, 25, 30]);
    expect(getLengths('M3', 'countersunk')[0]).toBe(8);
    expect(getLengths('M2', 'button')).toEqual([]);
    expect(getHeadSizes('M2', 'button')).toBeUndefined();
  });

  it('names the parts like the library, and recognises these names', () => {
    const names = [
      getPartName({ head: 'cap', kind: 'screw', length: 12, thread: 'M3' }),
      getPartName({ kind: 'nut', thread: 'M2.5' }),
      getPartName({ kind: 'washer', thread: 'M8' }),
      getPartName({ kind: 'insert', thread: 'M3', width: 4 }),
    ];

    expect(names).toEqual([
      'ISO 4762 M3 × 12',
      'ISO 4032 M2.5',
      'ISO 7089 M8',
      'Insert M3 × 5.7',
    ]);
    [...names, 'ISO 4762 M3 × 12 (4)'].forEach((name) =>
      expect(isPartName(name)).toBe(true),
    );
    expect(isPartName('Long screw')).toBe(false);
    expect(isPartName('ISO 4762 M3 × 12 of the lid')).toBe(false);
  });
});
