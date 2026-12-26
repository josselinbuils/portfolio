import { describe, expect, it } from 'vitest';

import { boundView, type View, zoomView } from './view';

describe('view', () => {
  /** Pixel of the image, from its center, that is at a point of the viewport. */
  function getPixel({ x, y, zoom }: View, point: { x: number; y: number }) {
    return { x: (point.x - x) / zoom, y: (point.y - y) / zoom };
  }

  it.each([
    ['the center of the viewport', { x: 0, y: 0 }],
    ['the pointer', { x: -200, y: 120 }],
  ])('keeps the pixel at %s in place when zooming', (_, point) => {
    const view = { x: 30, y: -50, zoom: 1 };
    const zoomed = zoomView(view, 2.5, point);
    const pixel = getPixel(view, point);

    expect(zoomed.zoom).toBe(2.5);
    expect(getPixel(zoomed, point).x).toBeCloseTo(pixel.x);
    expect(getPixel(zoomed, point).y).toBeCloseTo(pixel.y);
  });

  it('does not move at the ends of the zoom', () => {
    const view = { x: 30, y: -50, zoom: 8 };

    expect(zoomView(view, 12, { x: 100, y: 100 })).toEqual(view);
  });

  it('keeps a part of the image in the viewport', () => {
    const image = { height: 100, width: 200 };
    const viewport = { height: 500, width: 1000 };

    expect(boundView({ x: 5000, y: -5000, zoom: 2 }, image, viewport)).toEqual({
      x: 660,
      y: -310,
      zoom: 2,
    });
  });
});
