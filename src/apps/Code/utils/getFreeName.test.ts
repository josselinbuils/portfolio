import { describe, expect, it } from 'vitest';

import { getFreeName } from './getFreeName';

describe('getFreeName', () => {
  it('adds a number when the name is used', () => {
    expect(getFreeName('a.b.ts', [])).toBe('a.b.ts');
    expect(getFreeName('a.b.ts', ['a.b.ts'])).toBe('a.b-2.ts');
    expect(getFreeName('notes', ['notes', 'notes-2'])).toBe('notes-3');
  });
});
