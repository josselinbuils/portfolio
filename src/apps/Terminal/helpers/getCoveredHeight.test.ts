import { describe, expect, it } from 'vitest';

import { getCoveredHeight } from './getCoveredHeight';

describe('getCoveredHeight', () => {
  it('is what the keyboard hides of an element', () => {
    expect(getCoveredHeight(798, 844, { height: 508, scale: 1 })).toBe(290);
  });

  it('is null without a keyboard', () => {
    expect(getCoveredHeight(798, 844, { height: 844, scale: 1 })).toBe(0);
  });

  it('is null when the page is zoomed', () => {
    expect(getCoveredHeight(798, 844, { height: 422, scale: 2 })).toBe(0);
  });

  it('does not count what is out of the page', () => {
    expect(getCoveredHeight(1050, 800, { height: 800, scale: 1 })).toBe(0);
  });
});
