import { describe, expect, it } from 'vitest';

import {
  completeFormula,
  cycleReference,
  getOpenFunction,
  getReferences,
  getReferenceText,
  getTypedName,
  isReferenceExpected,
} from './formulaText';

describe('formulaText', () => {
  it('completes a formula', () => {
    expect(completeFormula('=sum(a1:b2, round(c3')).toBe(
      '=SUM(A1:B2, ROUND(C3))',
    );
    expect(completeFormula(`='my sheet'!a1&"a(b"`)).toBe(
      `='my sheet'!A1&"a(b"`,
    );
  });

  it('cycles the fixed parts of a reference', () => {
    const texts = ['=1+a1*2'];

    for (let step = 0; step < 4; step++) {
      texts.push(cycleReference(texts[step], 4)?.text ?? '');
    }
    expect(texts.slice(1)).toEqual([
      '=1+$a$1*2',
      '=1+a$1*2',
      '=1+$a1*2',
      '=1+a1*2',
    ]);
    expect(cycleReference("='A b'!B2:C3", 12)?.text).toBe("='A b'!$B$2:$C$3");
    expect(cycleReference('=1+2', 4)).toBeUndefined();
  });

  it('finds the references with their positions', () => {
    expect(getReferences('=A1+Costs!B2:C3')).toMatchObject([
      { end: 3, range: { bottom: 0, left: 0, right: 0, top: 0 }, start: 1 },
      { end: 15, sheetName: 'Costs', start: 4 },
    ]);
    expect(getReferences('A1')).toEqual([]);
  });

  it('knows where a reference can be picked', () => {
    expect(isReferenceExpected('=', 1)).toBe(true);
    expect(isReferenceExpected('=SUM(', 5)).toBe(true);
    expect(isReferenceExpected('=A1', 3)).toBe(false);
    expect(isReferenceExpected('="a+', 4)).toBe(false);
    expect(isReferenceExpected('=1+2', 3)).toBe(false);
    expect(isReferenceExpected('a+', 2)).toBe(false);
  });

  it('finds the function being typed', () => {
    expect(getTypedName('=1+su', 5)).toEqual({ name: 'SU', start: 3 });
    expect(getTypedName('=SUM(', 5)).toBeUndefined();
    expect(getOpenFunction('=IF(SUM(1,2),(3', 15)).toEqual({
      argumentIndex: 1,
      name: 'IF',
    });
  });

  it('writes the references', () => {
    expect(
      getReferenceText({ bottom: 2, left: 1, right: 2, top: 1 }, 'Two words'),
    ).toBe("'Two words'!B2:C3");
    expect(
      getReferenceText({ bottom: 1_048_575, left: 1, right: 1, top: 0 }),
    ).toBe('B:B');
  });
});
