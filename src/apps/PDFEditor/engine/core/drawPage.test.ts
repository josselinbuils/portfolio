import { describe, expect, it } from 'vitest';

import { type Box } from '../../types/Geometry';
import { createTestEngine, readTestFile } from '../testing/createTestEngine';
import { drawPage } from './drawPage';

describe('drawPage', () => {
  const setup = async () => {
    const { engine, methods } = await createTestEngine();
    methods.openFile(await readTestFile('google-docs.pdf'));
    return (scale: number, area?: Box) =>
      drawPage(engine.pdfium, engine.document.getPage(0), scale, area);
  };

  it('draws a page at a scale', async () => {
    const draw = await setup();
    const { height, pixels, width } = draw(0.5);

    expect([width, height]).toEqual([298, 421]);
    expect(pixels).toHaveLength(298 * 421 * 4);
    expect([...pixels.subarray(0, 4)]).toEqual([255, 255, 255, 255]);
    expect(pixels.some((value) => value < 100)).toBe(true);
  });

  it('draws a part of a page as in the whole page', async () => {
    const draw = await setup();
    const page = draw(1);
    const part = draw(1, { height: 40, width: 300, x: 60, y: 70 });

    for (let y = 0; y < part.height; y++) {
      const start = ((y + 70) * page.width + 60) * 4;

      expect(part.pixels.subarray(y * 300 * 4, (y + 1) * 300 * 4)).toEqual(
        page.pixels.subarray(start, start + 300 * 4),
      );
    }
  });

  it('lowers the scale of a picture that would be too large', async () => {
    const draw = await setup();
    const { height, scale, width } = draw(100);

    expect(width * height).toBeLessThanOrEqual(2 ** 25 + width);
    expect(scale).toBeLessThan(10);
    expect(width).toBe(Math.round(596 * scale));
  });
});
