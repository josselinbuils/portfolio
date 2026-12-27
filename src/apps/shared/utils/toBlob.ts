/** Reads the canvas at once, and encodes it without any loss in the background. */
export function toBlob(
  canvas: HTMLCanvasElement,
  type: 'image/png' | 'image/webp' = 'image/png',
): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error('Unable to encode the image')),
      type,
      1,
    ),
  );
}
