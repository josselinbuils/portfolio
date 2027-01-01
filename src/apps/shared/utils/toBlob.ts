/** Reads the canvas at once, and encodes it in the background, without any loss by default. */
export function toBlob(
  canvas: HTMLCanvasElement,
  type: 'image/png' | 'image/webp' = 'image/png',
  quality = 1,
): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error('Unable to encode the image')),
      type,
      quality,
    ),
  );
}
