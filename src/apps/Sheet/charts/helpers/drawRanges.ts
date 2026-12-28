import { type Rect } from '../../components/Grid/helpers/view';
import { drawShape } from './drawShape';
import { getPoint } from './getPoint';
import { type Frame, type GroupData } from './layoutPlot';
import { applyStroke, resolveStroke } from './looks';

type Range = {
  first: number;
  high: number;
  last: number;
  low: number;
  ratio: number;
};

const COLOR = '#000000';
const DOWN_FILL = '#404040';
const UP_FILL = '#ffffff';

/** Lines from the highest point of a category to its lowest one, or to the axis. */
export function drawRangeLines(
  context: CanvasRenderingContext2D,
  frame: Frame,
  data: GroupData,
  plot: Rect,
): void {
  const { dropLine, highLowLine } = data.group;
  const { max, min } = frame.valueScale;
  const axisValue = Math.min(Math.max(0, min), max);

  for (const [line, getEnd] of [
    [dropLine, () => axisValue],
    [highLowLine, ({ low }: Range) => low],
  ] as const) {
    if (!line || !applyStroke(context, resolveStroke(line, COLOR))) {
      continue;
    }
    context.beginPath();
    getRanges(frame, data).forEach((range) => {
      const start = getPoint(frame, plot, range.ratio, range.high);
      const end = getPoint(frame, plot, range.ratio, getEnd(range));

      context.moveTo(start.x, start.y);
      context.lineTo(end.x, end.y);
    });
    context.stroke();
  }
}

/** Bars from the first series to the last one, such as the opening and the closing of a share. */
export function drawUpDownBars(
  context: CanvasRenderingContext2D,
  frame: Frame,
  data: GroupData,
  plot: Rect,
): void {
  const { upDownBars } = data.group;

  if (!upDownBars || data.series.length < 2) {
    return;
  }
  const width = (frame.slotSize * plot.width) / (1 + upDownBars.gap);

  getRanges(frame, data).forEach(({ first, last, ratio }) => {
    const isUp = last >= first;
    const start = getPoint(frame, plot, ratio, Math.max(first, last));
    const end = getPoint(frame, plot, ratio, Math.min(first, last));

    drawShape(
      context,
      isUp ? upDownBars.up : upDownBars.down,
      {
        height: Math.max(Math.abs(end.y - start.y), 1),
        width,
        x: start.x - width / 2,
        y: Math.min(start.y, end.y),
      },
      isUp ? UP_FILL : DOWN_FILL,
      COLOR,
    );
  });
}

/** One per category that has values. */
function getRanges(frame: Frame, { series }: GroupData): Range[] {
  const categories = series.at(0)?.categories ?? [];
  const count = Math.max(0, ...series.map(({ spans }) => spans.length));

  return Array.from({ length: count }, (_, index) => index).flatMap((index) => {
    const values = series.flatMap(({ spans }) => spans.at(index)?.end ?? []);
    const ratio = frame.getCategoryRatio(index, categories.at(index));

    return values.length > 0 && !Number.isNaN(ratio)
      ? [
          {
            first: values[0],
            high: Math.max(...values),
            last: values[values.length - 1],
            low: Math.min(...values),
            ratio,
          },
        ]
      : [];
  });
}
