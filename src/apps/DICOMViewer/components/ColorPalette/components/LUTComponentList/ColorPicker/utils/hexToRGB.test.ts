import { describe, expect, it } from 'vitest';

import { hexToRGB } from './hexToRGB';

describe('hexToRGB', () => {
  it('converts a hexadecimal color', () => {
    expect(hexToRGB('#ff8000')).toEqual([255, 128, 0]);
    expect(hexToRGB('#0A0b0C')).toEqual([10, 11, 12]);
  });

  it('returns undefined when there is no component', () => {
    expect(hexToRGB('#')).toBeUndefined();
  });
});
