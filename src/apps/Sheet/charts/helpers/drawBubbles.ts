import { type Rect } from '../../components/Grid/helpers/view';
import { type Chart } from '../types';
import { getBubbleSize } from './bubbles';
import { type LabelPlace } from './drawLabels';
import { getPoint } from './getPoint';
import { type Frame, type GroupData } from './layoutPlot';
import { applyStroke, getLook, resolveStroke } from './looks';

const EMPTY_FILL = '#ffffff';

export function drawBubbles(
  context: CanvasRenderingContext2D,
  chart: Chart,
  frame: Frame,
  { group, series: allSeries }: GroupData,
  plot: Rect,
): LabelPlace[] {
  return allSeries.flatMap((data) => {
    const { categories, series, spans } = data;

    return spans.flatMap((span, index) => {
      const ratio = frame.getCategoryRatio(index, categories.at(index));
      const size = getBubbleSize(data, index);
      const radius = frame.getBubbleRadius(group, size);

      if (!span || radius === 0) {
        return [];
      }
      const { x, y } = getPoint(frame, plot, ratio, span.end);
      const { fill, stroke } = getLook(chart, group, series, index);
      const isEmpty = size < 0 && series.invertsNegatives;

      context.beginPath();
      context.arc(x, y, radius, 0, 2 * Math.PI);

      if (fill !== null) {
        context.fillStyle = isEmpty ? EMPTY_FILL : fill;
        context.fill();
      }
      if (
        applyStroke(
          context,
          isEmpty ? resolveStroke({ color: fill }, fill) : stroke,
        )
      ) {
        context.stroke();
      }
      return [
        {
          data,
          index,
          item: span.item,
          rect: {
            height: 2 * radius,
            width: 2 * radius,
            x: x - radius,
            y: y - radius,
          },
        },
      ];
    });
  });
}
