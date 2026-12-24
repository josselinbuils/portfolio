import { describe, expect, it } from 'vitest';

import { pickMask, upscaleMask } from './slimSam';

describe('slimSam', () => {
  const click = { label: 1, x: 100, y: 100 } as const;
  const scale = 0.5; // the click is in the mask pixel 12, 12

  /** Logits that are positive in squares given by their corner and size. */
  function createMask(...squares: [number, number, number][]): Float32Array {
    return Float32Array.from({ length: 256 ** 2 }, (_, i) =>
      squares.some(
        ([x, y, size]) =>
          i % 256 >= x &&
          i % 256 < x + size &&
          Math.floor(i / 256) >= y &&
          Math.floor(i / 256) < y + size,
      )
        ? 5
        : -5,
    );
  }

  function count(mask: Float32Array | Uint8Array): number {
    return Array.from(mask).filter((value) => value > 0).length;
  }

  describe('pickMask', () => {
    const masks = new Float32Array(3 * 256 ** 2);

    masks.set(createMask([0, 0, 40]));
    masks.set(createMask([5, 5, 20]), 256 ** 2);
    masks.set(createMask([8, 8, 6]), 2 * 256 ** 2);

    it('takes the whole rather than a part of a similar score', () => {
      const scores = Float32Array.of(0.6, 0.85, 0.95);

      expect(count(pickMask(masks, scores, [click], scale))).toBe(20 ** 2);
    });

    it('takes the best score once there are several points', () => {
      const scores = Float32Array.of(0.6, 0.85, 0.95);

      expect(count(pickMask(masks, scores, [click, click], scale))).toBe(
        6 ** 2,
      );
    });

    it('drops what is not clicked and fills the specks', () => {
      const noisy = createMask([5, 5, 40], [80, 80, 10]);

      noisy[20 * 256 + 20] = -5;

      expect(count(pickMask(noisy, Float32Array.of(1), [click], scale))).toBe(
        40 ** 2,
      );
    });
  });

  describe('upscaleMask', () => {
    it('ignores the padding of the encoder', () => {
      // A 2048 × 1024 image is encoded as 1024 × 512
      const mask = upscaleMask(createMask([0, 0, 128]), 0.5, 2048, 1024);

      expect(count(mask) / 1024 ** 2).toBeCloseTo(1, 4);
    });
  });
});
