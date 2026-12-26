import { describe, expect, it } from 'vitest';

import { type Sheet } from '../../types/Workbook';
import { getRegion, getUsedRange, setCells } from './cells';

describe('cells', () => {
  const sheet = setCells(
    { rows: new Map() } as unknown as Sheet,
    ['..x...', '.x....', 'xx.x..', '......', 'x....x'].flatMap((line, row) =>
      line
        .split('')
        .flatMap((character, column) =>
          character === 'x'
            ? [{ cell: { styleIndex: 0, value: 1 }, position: { column, row } }]
            : [],
        ),
    ),
  );

  it('finds the filled cells around one', () => {
    expect(getRegion(sheet, { column: 1, row: 1 })).toEqual({
      bottom: 2,
      left: 0,
      right: 3,
      top: 0,
    });
    expect(getRegion(sheet, { column: 5, row: 4 })).toEqual({
      bottom: 4,
      left: 5,
      right: 5,
      top: 4,
    });
  });

  it('finds the range of the filled cells', () => {
    expect(getUsedRange(sheet)).toEqual({
      bottom: 4,
      left: 0,
      right: 5,
      top: 0,
    });
  });
});
