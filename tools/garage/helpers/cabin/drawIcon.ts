import { type IconDefinition } from '@fortawesome/fontawesome-svg-core';

/** With its color, in the middle of a place, as high as said. */
export function drawIcon(
  context: CanvasRenderingContext2D,
  { icon: [width, height, , , path] }: IconDefinition,
  x: number,
  y: number,
  size: number,
): void {
  context.save();
  context.translate(x, y);
  context.scale(size / height, size / height);
  context.translate(-width / 2, -height / 2);
  context.fill(new Path2D(path as string));
  context.restore();
}
