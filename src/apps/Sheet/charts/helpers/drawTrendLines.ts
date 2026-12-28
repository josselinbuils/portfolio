import { type Rect } from '../../components/Grid/helpers/view';
import { getLineHeight } from '../../store/utils/text';
import { type ChartFont } from '../types';
import { type LabelOptions } from './drawLabels';
import { getPoint } from './getPoint';
import { type TrendCurve } from './getTrendCurves';
import { type Frame } from './layoutPlot';
import { applyStroke, resolveStroke } from './looks';
import { createTextBlock, drawTextBlock } from './texts';
import {
  formatCoefficient,
  getEquation,
  type TextPart,
  TREND_COLOR,
} from './trendTexts';

const GAP = 4;
const RAISED_SIZE = 0.7;

/** Draws the trend lines over the series, with their equations. */
export function drawTrendLines(
  context: CanvasRenderingContext2D,
  frame: Frame,
  plot: Rect,
  options: LabelOptions,
): void {
  context.save();
  context.beginPath();
  context.rect(plot.x, plot.y, plot.width, plot.height);
  context.clip();
  context.lineJoin = 'round';

  for (const { points, trendLine } of frame.trendCurves) {
    if (applyStroke(context, resolveStroke(trendLine.stroke, TREND_COLOR))) {
      context.beginPath();
      points.forEach((point) => {
        const { x, y } = getPoint(
          frame,
          plot,
          frame.getTrendRatio(point.x),
          point.y,
        );

        context.lineTo(x, y);
      });
      context.stroke();
    }
  }
  context.restore();

  frame.trendCurves.forEach((curve) => {
    drawEquation(context, frame, plot, curve, options);
  });
}

/** Over the end of the line, unless the file moves it. */
function drawEquation(
  context: CanvasRenderingContext2D,
  frame: Frame,
  plot: Rect,
  { points, trend, trendLine }: TrendCurve,
  { formatNumber, size }: LabelOptions,
): void {
  const { font, format, hasDetermination, hasEquation, kind, offset } =
    trendLine;

  if (!trend || !(hasDetermination || hasEquation)) {
    return;
  }
  const formatValue = (value: number): string =>
    formatCoefficient(value, format, formatNumber);
  const lines: TextPart[][] = [
    ...(hasEquation
      ? [getEquation(kind, trend.coefficients, formatValue)]
      : []),
    ...(hasDetermination
      ? [
          [
            { text: 'R' },
            { isRaised: true, text: '2' },
            { text: ` = ${formatValue(trend.determination)}` },
          ],
        ]
      : []),
  ];
  const layouts = lines.map((parts) => layoutParts(parts, font));
  const lineHeight = getLineHeight(font);
  const height = lines.length * lineHeight;
  const width = Math.max(...layouts.map((layout) => layout.width));
  const last = points[points.length - 1];
  const end = getPoint(frame, plot, frame.getTrendRatio(last.x), last.y);
  const limit = (value: number, start: number, room: number): number =>
    Math.max(Math.min(value, start + room), start);
  const left =
    limit(end.x - width - GAP, plot.x, plot.width - width) +
    offset.x * size.width;
  const top =
    limit(end.y - height - GAP, plot.y, plot.height - height) +
    offset.y * size.height;

  layouts.forEach(({ blocks }, index) => {
    blocks.forEach(({ block, isRaised, x }) => {
      drawTextBlock(
        context,
        block,
        left + x,
        top + (index + (isRaised ? 0.25 : 0.5)) * lineHeight,
        { align: 'left' },
      );
    });
  });
}

function layoutParts(parts: readonly TextPart[], font: ChartFont) {
  let width = 0;
  const blocks = parts.map(({ isRaised, text }) => {
    const block = createTextBlock(
      text,
      isRaised ? { ...font, fontSize: font.fontSize * RAISED_SIZE } : font,
    );
    const x = width;
    width += block.width;

    return { block, isRaised, x };
  });

  return { blocks, width };
}
