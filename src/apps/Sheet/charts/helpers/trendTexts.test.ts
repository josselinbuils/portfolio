import { describe, expect, it } from 'vitest';

import { type TrendLine } from '../types';
import { formatCoefficient, getEquation } from './trendTexts';

describe('getEquation', () => {
  function getText(kind: TrendLine['kind'], coefficients: number[]): string {
    return getEquation(kind, coefficients, (value) =>
      formatCoefficient(value, undefined, (number, format) =>
        format === 'General' ? String(number) : number.toExponential(0),
      ),
    )
      .map(({ isRaised, text }) => (isRaised ? `^${text}` : text))
      .join('');
  }

  it('writes the terms from the highest power, with few digits', () => {
    expect(getText('polynomial', [17, 6.035714, -0.535714])).toBe(
      'y = -0.5357x^2 + 6.0357x + 17',
    );
    expect(getText('linear', [-12345.678, 1])).toBe('y = x - 12346');
    expect(getText('linear', [5, 0])).toBe('y = 5');
    expect(getText('linear', [0, 0.00002])).toBe('y = 2e-5x');
  });

  it('writes the other kinds', () => {
    expect(getText('exponential', [3, -0.5])).toBe('y = 3e^-0.5x');
    expect(getText('logarithmic', [7, 2])).toBe('y = 2ln(x) + 7');
    expect(getText('power', [4, 1.5])).toBe('y = 4x^1.5');
  });
});
