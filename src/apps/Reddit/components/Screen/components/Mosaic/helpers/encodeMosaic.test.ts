import { describe, expect, it } from 'vitest';

import { palettes } from '../../../../../palettes';
import { encodeMosaic } from './encodeMosaic';

describe('encodeMosaic', () => {
  /** Horizontal gradient, from blue to orange. */
  function createImage(width: number, height: number) {
    const data = new Uint8ClampedArray(width * height * 4);

    for (let i = 0; i < width * height; i++) {
      const share = (i % width) / (width - 1);
      data.set([255 * share, 160 * share, 200 * (1 - share), 255], i * 4);
    }
    return { data, height, width };
  }

  function getColor(data: Uint8ClampedArray, index: number) {
    return `#${Array.from(data.slice(index * 4, index * 4 + 3), (value) =>
      value.toString(16).padStart(2, '0'),
    ).join('')}`;
  }

  it.each(['color', 'grey'] as const)(
    'keeps two colors of the %s palette in each cell',
    (name) => {
      const palette = palettes[name];
      const { data, height, width } = createImage(40, 36);

      encodeMosaic({ data, height, width }, palette);

      for (let y = 0; y < height; y += 3) {
        for (let x = 0; x < width; x += 2) {
          const colors = new Set(
            [0, 1, width, width + 1, 2 * width, 2 * width + 1].map((offset) =>
              getColor(data, y * width + x + offset),
            ),
          );

          expect(colors.size).toBeLessThanOrEqual(2);
          for (const color of colors) {
            expect(Object.values(palette)).toContain(color);
          }
        }
      }
      expect(getColor(data, 0)).not.toBe(getColor(data, width - 1));
    },
  );
});
