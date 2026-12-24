import { describe, expect, it } from 'vitest';

import { getScale } from './getScale';

describe('getScale', () => {
  it('picks the longest round length that fits', () => {
    expect(getScale(1)).toEqual({ label: '10 cm', lengthPx: 100 });
    expect(getScale(0.5)).toEqual({ label: '5 cm', lengthPx: 100 });
    expect(getScale(0.2)).toEqual({ label: '2 cm', lengthPx: 100 });
    expect(getScale(0.05)).toEqual({ label: '5 mm', lengthPx: 100 });
  });
});
