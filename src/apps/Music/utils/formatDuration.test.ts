import { describe, expect, it } from 'vitest';

import { formatDuration } from './formatDuration';

describe('formatDuration', () => {
  it.each([
    [0, '00:00'],
    [65, '01:05'],
    [3750, '62:30'],
  ])('formats %i seconds', (seconds, text) => {
    expect(formatDuration(seconds)).toBe(text);
  });
});
