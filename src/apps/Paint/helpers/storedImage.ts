import { toBlob } from '@/apps/shared/utils/toBlob';

import { isBlank } from './isBlank';
import { loadImage } from './loadImage';

const CACHE = 'paint-image';
const IMAGE_URL = '/paint-image.png';

let lastChange: Promise<unknown> = Promise.resolve();

export async function loadStoredImage(): Promise<HTMLImageElement | undefined> {
  await lastChange;

  try {
    const response = await caches.match(IMAGE_URL, { cacheName: CACHE });

    return response && (await loadImage(await response.blob()));
  } catch {
    // The storage is not available or its content is not an image
  }
}

/** Keeps the image in the browser, unless it is blank or there is no space. */
export function storeImage(canvas: HTMLCanvasElement): void {
  // The canvas can change before the end of the previous change
  const content = isBlank(canvas) ? undefined : toBlob(canvas);

  lastChange = Promise.all([content, lastChange])
    .then(async ([blob]) => {
      if (blob) {
        const cache = await caches.open(CACHE);
        await cache.put(IMAGE_URL, new Response(blob));
      } else {
        await caches.delete(CACHE);
      }
    })
    .catch(() => undefined);
}
