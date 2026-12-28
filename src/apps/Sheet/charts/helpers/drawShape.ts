import { type Rect } from '../../components/Grid/helpers/view';
import { type Shape } from '../types';
import { applyStroke, resolveStroke } from './looks';

export function drawShape(
  context: CanvasRenderingContext2D,
  shape: Shape,
  { height, width, x, y }: Rect,
  defaultFill: null | string,
  defaultStroke: null | string,
): void {
  const fill = shape.fill === undefined ? defaultFill : shape.fill;

  if (fill !== null) {
    context.fillStyle = fill;
    context.fillRect(x, y, width, height);
  }
  if (applyStroke(context, resolveStroke(shape.stroke, defaultStroke))) {
    context.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
  }
}
