const MAX_SIDE = 1600;
/** Part of the pixels that are at least as light as the paper. */
const PAPER_PART = 0.4;

/** Makes the light pixels transparent, unless some already are. */
export function clearPaper(pixels: Uint8ClampedArray): boolean {
  const lights: number[] = [];

  for (let index = 0; index < pixels.length; index += 4) {
    if (pixels[index + 3] < 255) {
      return false;
    }
    lights.push(
      0.3 * pixels[index] + 0.59 * pixels[index + 1] + 0.11 * pixels[index + 2],
    );
  }
  const paper = lights.toSorted((a, b) => b - a)[
    Math.floor(lights.length * PAPER_PART)
  ];
  const dark = paper * 0.55;
  const light = paper * 0.85;

  lights.forEach((value, index) => {
    pixels[index * 4 + 3] = (255 * (light - value)) / (light - dark);
  });
  return true;
}

/** Keeps the ink of a signature that was photographed, without the paper. */
export async function removePaper(file: Blob): Promise<Blob> {
  const image = await createImageBitmap(file).catch(() => {
    throw new Error('This picture cannot be read.');
  });
  const scale = Math.min(1, MAX_SIDE / Math.max(image.height, image.width));
  const canvas = new OffscreenCanvas(
    Math.ceil(image.width * scale),
    Math.ceil(image.height * scale),
  );
  const context = canvas.getContext('2d');

  if (!context) {
    throw new Error('This picture cannot be read.');
  }
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const picture = context.getImageData(0, 0, canvas.width, canvas.height);

  if (clearPaper(picture.data)) {
    context.putImageData(picture, 0, 0);
  }
  return canvas.convertToBlob({ type: 'image/png' });
}
