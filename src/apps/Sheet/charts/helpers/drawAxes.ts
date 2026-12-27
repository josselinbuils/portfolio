import { type Rect } from '../../components/Grid/helpers/view';
import { AXIS_GAP, type AxisLayout, type Frame } from './layoutPlot';
import { applyStroke, resolveStroke } from './looks';
import { drawTextBlock } from './texts';

const LINE_COLOR = '#868686';
const TICK_SIZE = 4;

export function drawAxes(
  context: CanvasRenderingContext2D,
  frames: readonly Frame[],
  plot: Rect,
  size: { height: number; width: number },
): void {
  for (const layout of frames.flatMap(({ axes }) => axes)) {
    if (!layout.axis.isDeleted) {
      drawLine(context, layout, plot);
      drawTexts(context, layout, plot, size);
    }
  }
}

export function drawGridLines(
  context: CanvasRenderingContext2D,
  frames: readonly Frame[],
  plot: Rect,
): void {
  for (const layout of frames.flatMap(({ axes }) => axes)) {
    const { axis, isHorizontal, marks } = layout;

    if (
      axis.gridLine &&
      applyStroke(context, resolveStroke(axis.gridLine, LINE_COLOR))
    ) {
      context.beginPath();
      marks.forEach((mark) => {
        addLine(
          context,
          isHorizontal,
          getPlace(layout, plot, mark),
          isHorizontal ? plot.y : plot.x,
          isHorizontal ? plot.y + plot.height : plot.x + plot.width,
        );
      });
      context.stroke();
    }
  }
}

/** On the middle of a pixel, to be sharp. */
function addLine(
  context: CanvasRenderingContext2D,
  isVertical: boolean,
  position: number,
  start: number,
  end: number,
): void {
  const place = Math.floor(position) + 0.5;

  if (isVertical) {
    context.moveTo(place, start);
    context.lineTo(place, end);
  } else {
    context.moveTo(start, place);
    context.lineTo(end, place);
  }
}

function drawLine(
  context: CanvasRenderingContext2D,
  layout: AxisLayout,
  plot: Rect,
): void {
  const { axis, isHorizontal, marks } = layout;

  if (!applyStroke(context, resolveStroke(axis.line, LINE_COLOR))) {
    return;
  }
  const { tickMark } = axis;
  const outside = getOutside(layout);
  const position = getLinePosition(layout, plot);

  context.beginPath();
  addLine(
    context,
    !isHorizontal,
    position,
    isHorizontal ? plot.x : plot.y,
    isHorizontal ? plot.x + plot.width : plot.y + plot.height,
  );
  if (tickMark !== 'none') {
    const start = tickMark === 'out' ? 0 : -TICK_SIZE;
    const end = tickMark === 'in' ? 0 : TICK_SIZE;

    marks.forEach((mark) => {
      addLine(
        context,
        isHorizontal,
        getPlace(layout, plot, mark),
        position + start * outside,
        position + end * outside,
      );
    });
  }
  context.stroke();
}

function drawTexts(
  context: CanvasRenderingContext2D,
  layout: AxisLayout,
  plot: Rect,
  size: { height: number; width: number },
): void {
  const { axis, isFar, isHorizontal, labels, title } = layout;
  const outside = getOutside(layout);
  const edge = isHorizontal
    ? plot.y + (isFar ? 0 : plot.height)
    : plot.x + (isFar ? plot.width : 0);
  const base =
    axis.labelPosition === 'nextTo' ? getLinePosition(layout, plot) : edge;
  let end = edge;

  if (labels && labels.size > 0) {
    const { angle, blocks } = labels;
    const start = base + outside * AXIS_GAP;

    blocks.forEach(({ block, ratio }) => {
      const place = getPlace(layout, plot, ratio);

      if (!isHorizontal) {
        drawTextBlock(context, block, start, place, {
          align: isFar ? 'left' : 'right',
        });
      } else if (angle === 0) {
        drawTextBlock(
          context,
          block,
          place,
          start + (outside * block.height) / 2,
        );
      } else {
        // The end of the text that is the closest to the axis is under its mark
        drawTextBlock(context, block, place, start + (outside * AXIS_GAP) / 2, {
          align: angle < 0 === isFar ? 'left' : 'right',
          angle,
        });
      }
    });
    const labelsEnd = start + outside * labels.size;
    end = outside > 0 ? Math.max(edge, labelsEnd) : Math.min(edge, labelsEnd);
  }
  if (title) {
    const { layout: titleLayout } = axis.title ?? {};
    const distance = end + outside * (AXIS_GAP + title.height / 2);
    const [x, y] = titleLayout
      ? [
          titleLayout.x * size.width +
            (isHorizontal ? title.width : title.height) / 2,
          titleLayout.y * size.height +
            (isHorizontal ? title.height : title.width) / 2,
        ]
      : isHorizontal
        ? [plot.x + plot.width / 2, distance]
        : [distance, plot.y + plot.height / 2];

    drawTextBlock(context, title, x, y, { angle: isHorizontal ? 0 : -90 });
  }
}

/** Of the line of the axis, along the other one. */
function getLinePosition(
  { crossRatio, isHorizontal }: AxisLayout,
  { height, width, x, y }: Rect,
): number {
  return isHorizontal ? y + (1 - crossRatio) * height : x + crossRatio * width;
}

/** 1 if the labels are after the plot, at the bottom or at the right. */
function getOutside({ isFar, isHorizontal }: AxisLayout): -1 | 1 {
  return isFar === isHorizontal ? -1 : 1;
}

/** Of a ratio along the axis. */
function getPlace(
  { isHorizontal }: AxisLayout,
  { height, width, x, y }: Rect,
  ratio: number,
): number {
  return isHorizontal ? x + ratio * width : y + (1 - ratio) * height;
}
