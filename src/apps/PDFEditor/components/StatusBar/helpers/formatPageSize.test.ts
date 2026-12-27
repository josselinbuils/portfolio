import { describe, expect, it } from 'vitest';

import { formatPageSize } from './formatPageSize';

describe('formatPageSize', () => {
  it('gives the name of the usual formats, in both directions', () => {
    expect(formatPageSize({ height: 841.89, width: 595.28 })).toBe(
      'A4, 210 × 297 mm',
    );
    expect(formatPageSize({ height: 612, width: 792 })).toBe(
      'Letter, 11 × 8.5 in',
    );
  });

  it('gives the size of the other pages', () => {
    expect(formatPageSize({ height: 100, width: 200 })).toBe('71 × 35 mm');
  });
});
