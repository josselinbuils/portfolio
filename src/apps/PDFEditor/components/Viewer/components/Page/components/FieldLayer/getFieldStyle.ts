import { type Box } from '../../../../../../types/Geometry';

/** Safari zooms on the fields that have a smaller text. */
const FONT_SIZE = 16;
const FONT_SIZE_MAX = 12;
const FONT_SIZE_MIN = 5;
const LINE_HEIGHT = 1.35;

/** The text has the size it has on the page, 0 being for what fits the box. */
export function getFieldStyle(
  { height, width, x, y }: Box,
  fontSize: number,
  isMultiline = false,
) {
  const fittingSize = isMultiline
    ? FONT_SIZE_MAX
    : Math.min(Math.max(height / LINE_HEIGHT, FONT_SIZE_MIN), FONT_SIZE_MAX);
  const scale = (fontSize || fittingSize) / FONT_SIZE;

  return {
    fontSize: `${FONT_SIZE}px`,
    height: height / scale,
    left: x,
    lineHeight: LINE_HEIGHT,
    top: y,
    transform: `scale(${scale})`,
    width: width / scale,
  };
}
