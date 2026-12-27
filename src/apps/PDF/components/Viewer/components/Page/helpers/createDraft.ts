import { type DrawingTool, type PDFState } from '../../../../../store/PDFApp';
import { type NewAnnotation } from '../../../../../types/Annotation';
import { type Point } from '../../../../../types/Geometry';
import { toBox } from '../../../../../utils/frames';

export type Draft = Extract<NewAnnotation, { type: DrawingTool }>;

/** What the points of the pointer draw. With `isStraight`, a square, a circle, or a line at an angle of 45° at most. */
export function createDraft(
  tool: DrawingTool,
  { color, fillColor, lineWidth, opacity }: PDFState['styles']['drawing'],
  points: Point[],
  isStraight: boolean,
): Draft {
  const [from] = points;
  const last = points[points.length - 1];

  if (tool === 'ink') {
    return { color, lineWidth, opacity, paths: [points], type: tool };
  }
  if (tool === 'arrow' || tool === 'line') {
    const to = isStraight ? straighten(from, last) : last;
    return { color, from, lineWidth, opacity, to, type: tool };
  }
  const size = Math.max(Math.abs(last.x - from.x), Math.abs(last.y - from.y));
  const to = isStraight
    ? {
        x: from.x + Math.sign(last.x - from.x) * size,
        y: from.y + Math.sign(last.y - from.y) * size,
      }
    : last;

  return {
    box: toBox(from, to),
    color,
    fillColor,
    lineWidth,
    opacity,
    type: tool,
  };
}

function straighten(from: Point, to: Point): Point {
  const step = Math.PI / 4;
  const angle =
    Math.round(Math.atan2(to.y - from.y, to.x - from.x) / step) * step;
  const length = Math.hypot(to.x - from.x, to.y - from.y);

  return {
    x: from.x + Math.cos(angle) * length,
    y: from.y + Math.sin(angle) * length,
  };
}
