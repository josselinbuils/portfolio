import { describe, expect, it } from 'vitest';

import { type Size } from '@/platform/interfaces/Size';

import { type Area, getView, PICTURE, SAFE_AREA } from './getView';

describe('getView', () => {
  const left: Area = { height: 400, width: 600, x: 100, y: 500 };

  it.each<[string, Size, Area]>([
    ['a window', { height: 770, width: 1280 }, SAFE_AREA],
    ['a small window', { height: 600, width: 1000 }, SAFE_AREA],
    ['a square window', { height: 900, width: 900 }, SAFE_AREA],
    ['a very wide window', { height: 1300, width: 5120 }, SAFE_AREA],
    ['the top of a phone', { height: 380, width: 390 }, left],
  ])('shows the whole area in %s', (_, size, area) => {
    const view = getView(size, area);
    const x = view.left + area.x * view.scale;
    const y = view.top + area.y * view.scale;

    expect(x).toBeGreaterThanOrEqual(-1e-6);
    expect(x + area.width * view.scale).toBeLessThanOrEqual(size.width + 1e-6);
    expect(y).toBeGreaterThanOrEqual(-1e-6);
    expect(y + area.height * view.scale).toBeLessThanOrEqual(
      size.height + 1e-6,
    );
  });

  it('shows the area above what covers the bottom', () => {
    const { scale, top } = getView({ height: 770, width: 1400 }, SAFE_AREA, 70);
    expect(top + SAFE_AREA.y * scale).toBeCloseTo(0);
    expect(top + (SAFE_AREA.y + SAFE_AREA.height) * scale).toBeCloseTo(700);
  });

  it('fills the height of a narrow window around the area', () => {
    expect(getView({ height: 1280, width: 400 }, left)).toEqual({
      left: -200,
      scale: 1,
      top: 0,
    });
  });

  it('leaves the same room on both sides of a very wide window', () => {
    const { left: room, scale } = getView(
      { height: 770, width: 4000 },
      SAFE_AREA,
    );
    expect(room).toBe((4000 - PICTURE.width * scale) / 2);
  });
});
