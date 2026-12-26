import { describe, expect, it } from 'vitest';

import { startWindowing } from './startWindowing';

describe('startWindowing', () => {
  function drag(windowWidth: number, clientX: number, clientY: number) {
    const viewport = { windowCenter: 100, windowWidth };

    startWindowing(viewport, { clientX: 0, clientY: 0 } as MouseEvent)({
      clientX,
      clientY,
    } as MouseEvent);

    return viewport;
  }

  it('has the same relative effect whatever the width', () => {
    for (const width of [226, 4096]) {
      const { windowCenter, windowWidth } = drag(width, -100, 100);

      expect(windowWidth / width).toBeCloseTo(0.61, 2);
      expect((windowCenter - 100) / width).toBeCloseTo(-0.5);
    }
  });

  it('keeps a width that can be drawn', () => {
    expect(drag(226, -5000, 0).windowWidth).toBe(2);
    expect(drag(4096, 5000, 0).windowWidth).toBe(65536);
  });
});
