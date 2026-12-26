import { describe, expect, it } from 'vitest';

import { getTileAt } from './tiles';

describe('getTileAt', () => {
  const area = { left: 50, right: 1396, top: 4 };

  it('gives the part of the screen of each edge', () => {
    expect(getTileAt({ clientX: 700, clientY: 0 }, area)).toBe('full');
    expect(getTileAt({ clientX: 20, clientY: 300 }, area)).toBe('left');
    expect(getTileAt({ clientX: 1399, clientY: 300 }, area)).toBe('right');
    expect(getTileAt({ clientX: 1399, clientY: -5 }, area)).toBe('full');
  });

  it('gives nothing in the middle nor along the top', () => {
    expect(getTileAt({ clientX: 700, clientY: 300 }, area)).toBeUndefined();
    expect(getTileAt({ clientX: 700, clientY: 12 }, area)).toBeUndefined();
  });
});
