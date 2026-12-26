import { type Request } from 'express';
import { describe, expect, it } from 'vitest';

import { getWords } from './getWords';

describe('getWords', () => {
  function get(words: unknown) {
    return getWords({ query: { words } } as unknown as Request);
  }

  it('gives the words', () => {
    expect(get('tcp/ip & co')).toBe('tcp/ip & co');
  });

  it.each([[undefined], ['  '], ['a'.repeat(101)], [['a', 'b']], [{ a: 'b' }]])(
    'refuses %j',
    (words) => {
      expect(() => get(words)).toThrow('Invalid words');
    },
  );
});
