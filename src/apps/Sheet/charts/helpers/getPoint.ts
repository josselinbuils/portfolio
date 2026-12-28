import { type Rect } from '../../components/Grid/helpers/view';
import { type Frame } from './layoutPlot';

export type Point = { x: number; y: number };

/** Place of a value over a category. */
export function getPoint(
  { isTurned, valueScale }: Frame,
  plot: Rect,
  categoryRatio: number,
  value: number,
): Point {
  const valueRatio = valueScale.getRatio(value);
  const [x, y] = isTurned
    ? [valueRatio, categoryRatio]
    : [categoryRatio, valueRatio];

  return { x: plot.x + x * plot.width, y: plot.y + (1 - y) * plot.height };
}
