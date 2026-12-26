/** Reads the canvas at once, and encodes it as a PNG in the background. */
export function toBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) =>
      blob ? resolve(blob) : reject(new Error('Unable to encode the image')),
    ),
  );
}
