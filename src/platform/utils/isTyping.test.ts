import { describe, expect, it } from 'vitest';

import { isTyping } from './isTyping';

describe('isTyping', () => {
  it.each([
    ['INPUT', 'number', true],
    ['INPUT', 'range', false],
    ['OPTION', undefined, true],
    ['SELECT', 'select-one', true],
    ['TEXTAREA', 'textarea', true],
    ['DIALOG', undefined, false],
  ])(
    'returns whether a %s (%s) receives the key',
    (tagName, type, expected) => {
      const event = { target: { tagName, type } } as unknown as KeyboardEvent;

      expect(isTyping(event)).toBe(expected);
    },
  );
});
