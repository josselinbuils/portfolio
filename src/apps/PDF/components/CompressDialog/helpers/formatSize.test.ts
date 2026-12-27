import { describe, expect, it } from 'vitest';

import { formatSize } from './formatSize';

describe('formatSize', () => {
  it.each([
    [120, '1 KB'],
    [640_400, '640 KB'],
    [999_600, '1.0 MB'],
    [23_031_000, '23.0 MB'],
  ])('writes %s bytes', (bytes, text) => {
    expect(formatSize(bytes)).toBe(text);
  });
});
