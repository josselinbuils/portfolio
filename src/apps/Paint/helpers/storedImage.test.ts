import { beforeEach, describe, expect, it, vi } from 'vitest';

import { loadStoredImage, storeImage } from './storedImage';

vi.mock('./loadImage', () => ({ loadImage: (file: Blob) => file.text() }));

describe('storedImage', () => {
  const stored = new Map<string, Response>();

  function createCanvas(content: string, pixel: number): HTMLCanvasElement {
    return {
      getContext: () => ({
        getImageData: () => ({
          data: new Uint8ClampedArray(4).fill(pixel),
        }),
      }),
      toBlob: (callback: BlobCallback) =>
        setTimeout(() => callback(new Blob([content]))),
    } as unknown as HTMLCanvasElement;
  }

  beforeEach(() => {
    stored.clear();
    vi.stubGlobal('caches', {
      delete: () => {
        stored.clear();
        return Promise.resolve(true);
      },
      match: (url: string) => Promise.resolve(stored.get(url)),
      open: () =>
        Promise.resolve({
          put: (url: string, response: Response) =>
            Promise.resolve(stored.set(url, response)),
        }),
    });
  });

  it('gives back the last image, even when it is still being stored', async () => {
    storeImage(createCanvas('first', 0));
    storeImage(createCanvas('second', 0));

    expect(await loadStoredImage()).toBe('second');
  });

  it('forgets the image once it is blank', async () => {
    storeImage(createCanvas('first', 0));
    storeImage(createCanvas('blank', 255));

    expect(await loadStoredImage()).toBeUndefined();
  });

  it('does without the storage', async () => {
    vi.stubGlobal('caches', undefined);
    storeImage(createCanvas('first', 0));

    expect(await loadStoredImage()).toBeUndefined();
  });
});
