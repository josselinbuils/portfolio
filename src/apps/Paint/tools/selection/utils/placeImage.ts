import { type Size } from '@/platform/interfaces/Size';

import { type Position } from '../../../utils/getPositionInCanvas';

/**
 * Puts an image around a point of the canvas. It is reduced to fit in the
 * canvas, and does not go out of it.
 */
export function placeImage(
  image: Size,
  { x, y }: Position,
  canvas: Size,
): Position & Size {
  const scale = Math.min(
    canvas.height / image.height,
    canvas.width / image.width,
    1,
  );
  const height = Math.max(Math.round(image.height * scale), 1);
  const width = Math.max(Math.round(image.width * scale), 1);

  return {
    height,
    width,
    x: Math.round(Math.min(Math.max(x - width / 2, 0), canvas.width - width)),
    y: Math.round(
      Math.min(Math.max(y - height / 2, 0), canvas.height - height),
    ),
  };
}
