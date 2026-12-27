import { type PagePicture } from '../types/Page';

/** The pixels go to the canvas, and cannot be used any more. */
export function showPicture(
  canvas: HTMLCanvasElement | null,
  { height, pixels, width }: PagePicture,
): void {
  if (canvas) {
    canvas.height = height;
    canvas.width = width;
    canvas.getContext('bitmaprenderer')?.transferFromImageBitmap(pixels);
  }
}
