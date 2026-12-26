import { describe, expect, it } from 'vitest';

import { moveFormula } from './moveFormula';

describe('moveFormula', () => {
  it('moves the references without $ and keeps the rest as it was written', () => {
    expect(
      moveFormula(`sum( A1:$B$2 , c$3,Sheet2!$D4, B:B,3:3)&"A1"&LOG10(A1)`, {
        columns: 1,
        rows: 2,
      }),
    ).toBe(`sum( B3:$B$2 , D$3,Sheet2!$D6, C:C,5:5)&"A1"&LOG10(B3)`);
  });

  it('gives an error for a reference that would be out of the sheet', () => {
    expect(moveFormula('A1+B2', { columns: -1, rows: 0 })).toBe('#REF!+A2');
  });
});
