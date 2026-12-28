import { type Rect } from '../../components/Grid/helpers/view';
import { getLineHeight } from '../../store/utils/text';
import { type Chart, type ChartGroup } from '../types';
import { createScale } from './createScale';
import { drawLabels, type LabelOptions } from './drawLabels';
import { drawMarker } from './drawMarker';
import { getRadius, LABEL_GAP } from './drawPies';
import { type Point } from './getPoint';
import { getSpans } from './getSpans';
import { applyStroke, getLook, resolveStroke } from './looks';
import { createTextBlock, drawTextBlock } from './texts';

const LINE_COLOR = '#868686';
const NAME_COUNT_MAX = 60;
/** Share of the room that the web keeps, whatever the size of the labels. */
const PART_MIN = 0.4;
/** Height of a division, in lines of text. */
const TICK_LINES = 0.75;
const TICK_COUNT_MAX = 10;

/** Draws the values around a center, on one spoke per category. */
export function drawRadar(
  context: CanvasRenderingContext2D,
  chart: Chart,
  group: ChartGroup,
  { height, width, x, y }: Rect,
  options: LabelOptions,
): void {
  const { formatNumber, read } = options;
  const allSeries = getSpans(group, chart.blanks, read);
  const groupAxes = group.axisIds.flatMap((id) => chart.axes.get(id) ?? []);
  const categoryAxis = groupAxes.find((axis) => !axis.isValue);
  const valueAxis = groupAxes.find((axis) => axis.isValue);
  const categories =
    allSeries.find((item) => item.categories.length > 0)?.categories ?? [];
  const count = Math.max(
    categories.length,
    ...allSeries.map(({ spans }) => spans.length),
  );

  if (count === 0) {
    return;
  }
  const hasCategories =
    !categoryAxis?.isDeleted && categoryAxis?.labelPosition !== 'none';
  const nameStep = Math.ceil(count / NAME_COUNT_MAX);
  const names = Array.from(
    { length: hasCategories ? Math.ceil(count / nameStep) : 0 },
    (_, rank) => {
      const index = rank * nameStep;

      return {
        block: createTextBlock(
          categories.length > 0
            ? (categories.at(index)?.text ?? '')
            : String(index + 1),
          categoryAxis?.font ?? chart.font,
          width / 4,
          2,
        ),
        direction: getRadarPoint({ x: 0, y: 0 }, 1, index, count),
      };
    },
  );
  const center = { x: x + width / 2, y: y + height / 2 };
  const getPlace = (index: number, distance: number): Point =>
    getRadarPoint(center, distance, index, count);
  const room = Math.min(height, width) / 2;
  const radius = Math.max(
    Math.min(
      room,
      ...names.flatMap(({ block, direction }) => [
        getRadius(width, block.width, direction.x),
        getRadius(height, block.height, direction.y),
      ]),
    ),
    room * PART_MIN,
  );
  const valueFont = valueAxis?.font ?? chart.font;
  const scale = createScale(
    allSeries.flatMap(({ spans }) => spans.flatMap((span) => span?.end ?? [])),
    {
      hasZero: false,
      isReversed: valueAxis?.isReversed ?? false,
      logBase: valueAxis?.logBase,
      max: valueAxis?.max,
      min: valueAxis?.min,
      step: valueAxis?.step,
      tickCount: Math.min(
        Math.max(
          Math.floor(radius / (getLineHeight(valueFont) * TICK_LINES)),
          1,
        ),
        TICK_COUNT_MAX,
      ),
    },
  );
  const addPolygon = (size: number): void => {
    for (let index = 0; index < count; index++) {
      const point = getPlace(index, size);

      context.lineTo(point.x, point.y);
    }
    context.closePath();
  };

  if (
    valueAxis?.gridLine &&
    applyStroke(context, resolveStroke(valueAxis.gridLine, LINE_COLOR))
  ) {
    scale.ticks.forEach((tick) => {
      context.beginPath();
      addPolygon(scale.getRatio(tick) * radius);
      context.stroke();
    });
  }
  const places = allSeries.flatMap((data) => {
    const { series, spans } = data;
    const points = spans.map(
      (span, index) =>
        span && {
          index,
          item: span.item,
          ...getPlace(
            index,
            Math.min(Math.max(scale.getRatio(span.end), 0), 1) * radius,
          ),
        },
    );
    const look = getLook(chart, group, series);
    const shownPoints = points.flatMap((point) => point ?? []);
    const isClosed = group.isFilled || shownPoints.length === count;

    context.beginPath();
    (isClosed ? shownPoints : points).forEach((point, index) => {
      if (point && (isClosed || points[index - 1])) {
        context.lineTo(point.x, point.y);
      } else if (point) {
        context.moveTo(point.x, point.y);
      }
    });
    const [first] = points;

    if (isClosed) {
      context.closePath();
    } else if (first && points[count - 1]) {
      context.lineTo(first.x, first.y);
    }
    context.lineJoin = 'round';

    if (look.fill !== null) {
      context.fillStyle = look.fill;
      context.fill();
    }
    if (applyStroke(context, look.stroke)) {
      context.stroke();
    }
    shownPoints.forEach((point) => {
      drawMarker(
        context,
        getLook(chart, group, series, point.index).marker,
        point,
      );
    });
    return shownPoints.map(({ index, item, ...point }) => ({
      data,
      index,
      item,
      rect: { ...point, height: 0, width: 0 },
    }));
  });

  if (valueAxis && !valueAxis.isDeleted) {
    if (applyStroke(context, resolveStroke(valueAxis.line, LINE_COLOR))) {
      context.beginPath();

      for (let index = 0; index < count; index++) {
        const end = getPlace(index, radius);

        context.moveTo(center.x, center.y);
        context.lineTo(end.x, end.y);
      }
      context.stroke();
    }
    if (valueAxis.labelPosition !== 'none') {
      const format =
        valueAxis.format ?? read(group.series.at(0)?.values).format;

      scale.ticks.forEach((tick) => {
        drawTextBlock(
          context,
          createTextBlock(formatNumber(tick, format), valueFont),
          center.x - LABEL_GAP,
          center.y - scale.getRatio(tick) * radius,
          { align: 'right' },
        );
      });
    }
  }
  names.forEach(({ block, direction }) => {
    drawTextBlock(
      context,
      block,
      center.x + direction.x * (radius + LABEL_GAP + block.width / 2),
      center.y + direction.y * (radius + LABEL_GAP + block.height / 2),
    );
  });
  drawLabels(context, group, places, options);
}

/** The first category is at the top, and the next ones turn clockwise. */
export function getRadarPoint(
  center: Point,
  /** From the center to the edge. */
  radius: number,
  index: number,
  count: number,
): Point {
  const angle = (index / count) * 2 * Math.PI;

  return {
    x: center.x + Math.sin(angle) * radius,
    y: center.y - Math.cos(angle) * radius,
  };
}
