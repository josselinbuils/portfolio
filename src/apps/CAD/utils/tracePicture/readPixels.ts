import { type Pixels } from './createField';

/** Enough to see the details, without taking too long. */
const SIZE_MAX = 1024;

/** Reads a picture of any format that the browser knows. */
export async function readPixels(file: Blob): Promise<Pixels> {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;

  try {
    await image.decode();
  } catch {
    throw new Error('This picture cannot be read.');
  } finally {
    URL.revokeObjectURL(url);
  }
  // Some drawings do not tell their size
  const height = image.naturalHeight || SIZE_MAX;
  const width = image.naturalWidth || SIZE_MAX;
  const isDrawing = file.type === 'image/svg+xml';
  const scale = Math.min(
    SIZE_MAX / Math.max(height, width),
    // Pixels would only be repeated
    isDrawing ? Infinity : 1,
  );
  const canvas = new OffscreenCanvas(
    Math.max(Math.round(width * scale), 1),
    Math.max(Math.round(height * scale), 1),
  );
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  return context.getImageData(0, 0, canvas.width, canvas.height);
}
