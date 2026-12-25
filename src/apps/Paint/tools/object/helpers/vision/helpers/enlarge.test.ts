import { type InferenceSession, type Tensor } from 'onnxruntime-web/webgpu';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { enlarge } from './enlarge';

describe('enlarge', () => {
  /** Repeats the pixels instead of running the model. */
  const session = {
    run: ({ input }: { input: Tensor }) => {
      const [, , height, width] = input.dims;
      const from = input.data as Float32Array;
      const data = new Float32Array(from.length * 4);

      for (let i = 0; i < data.length; i++) {
        const channel = Math.floor(i / (width * height * 4));
        const y = Math.floor(i / (width * 2)) % (height * 2);
        const x = i % (width * 2);

        data[i] = from[(channel * height + (y >> 1)) * width + (x >> 1)];
      }
      return Promise.resolve({ output: { data } });
    },
  } as unknown as InferenceSession;

  beforeEach(() => {
    vi.stubGlobal(
      'ImageData',
      class {
        readonly data: Uint8ClampedArray;

        constructor(
          readonly width: number,
          readonly height: number,
        ) {
          this.data = new Uint8ClampedArray(width * height * 4);
        }
      },
    );
  });

  function createImage(
    width: number,
    height: number,
    getPixel: (x: number, y: number) => number[],
  ): ImageData {
    const image = new ImageData(width, height);

    for (let i = 0; i < width * height; i++) {
      image.data.set(getPixel(i % width, Math.floor(i / width)), i * 4);
    }
    return image;
  }

  it.each([
    [1, 1],
    [47, 49],
    [257, 700],
  ])('draws every pixel of a %i x %i image', async (width, height) => {
    const progress: number[] = [];
    const getPixel = (x: number, y: number): number[] => [
      x % 251,
      y % 241,
      (x * 7 + y * 13) % 239,
      x % 2 ? 255 : 100,
    ];
    const { data } = await enlarge(
      session,
      createImage(width, height, getPixel),
      (ratio) => progress.push(ratio),
    );
    const wrong = Array.from({ length: width * height * 4 }, (_, i) => {
      const x = i % (width * 2);
      const y = Math.floor(i / (width * 2));
      const pixel = getPixel(x >> 1, y >> 1);

      return pixel.some((value, channel) => data[i * 4 + channel] !== value);
    }).filter(Boolean);

    expect(wrong).toHaveLength(0);
    expect(progress.at(-1)).toBe(1);
  });

  it('spreads the visible colors under the transparent pixels', async () => {
    const image = createImage(3, 1, (x) =>
      x === 0 ? [200, 100, 50, 255] : [0, 0, 0, 0],
    );
    const { data } = await enlarge(session, image, () => undefined);

    expect(Array.from(data.slice(-4))).toEqual([200, 100, 50, 0]);
  });
});
