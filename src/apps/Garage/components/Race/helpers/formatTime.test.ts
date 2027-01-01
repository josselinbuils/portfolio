import { describe, expect, it } from 'vitest';

import { formatTime } from './formatTime';

describe('formatTime', () => {
  it('always has two digits for the seconds', () => {
    expect(formatTime(5.004)).toBe('0:05.00');
    expect(formatTime(59.999)).toBe('1:00.00');
    expect(formatTime(192.3)).toBe('3:12.30');
  });
});
