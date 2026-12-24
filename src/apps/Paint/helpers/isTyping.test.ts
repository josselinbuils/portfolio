import { describe, expect, it } from 'vitest';

import { isTyping } from './isTyping';

describe('isTyping', () => {
  it.each([
    ['INPUT', true],
    ['TEXTAREA', true],
    ['DIALOG', false],
  ])('returns whether a %s receives the key: %s', (tagName, expected) => {
    const event = { target: { tagName } } as unknown as KeyboardEvent;

    expect(isTyping(event)).toBe(expected);
  });
});
