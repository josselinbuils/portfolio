import { type Rect } from '../../components/Grid/helpers/view';
import { type Chart, type ChartGroup } from '../types';
import { drawBubbles } from './drawBubbles';
import { type LabelPlace } from './drawLabels';
import { drawMarker } from './drawMarker';
import { drawRangeLines, drawUpDownBars } from './drawRanges';
import { drawBlock, drawBox, drawRibbon, shift } from './drawRelief';
import { getPoint } from './getPoint';
import { type SeriesData } from './getSpans';
import { type Frame, type GroupData } from './layoutPlot';
import { applyStroke, getLook, type Look, type ResolvedStroke } from './looks';

const DRAWERS = {
  area: drawAreas,
  bar: drawBars,
  bubble: drawBubbles,
  line: drawLines,
  scatter: drawLines,
};
const LINE_MARGIN = 5;

/** Draws the series of a group and gives where the labels of their points go. */
export function drawSeries(
  context: CanvasRenderingContext2D,
  chart: Chart,
  frame: Frame,
  data: GroupData,
  plot: Rect,
): LabelPlace[] {
  const { kind } = data.group;
  // The marks and the ends of the lines go a little over the edges
  const margin = kind === 'area' || kind === 'bar' ? 0 : LINE_MARGIN;
  const draw = DRAWERS[kind as keyof typeof DRAWERS];
  const { x: right, y: top } = frame.relief?.depth ?? { x: 0, y: 0 };

  context.save();
  context.beginPath();
  context.rect(
    plot.x - margin,
    plot.y - margin - top,
    plot.width + 2 * margin + right,
    plot.height + 2 * margin + top,
  );
  context.clip();
  drawRangeLines(context, frame, data, plot);
  const places = draw(context, chart, frame, data, plot);
  drawUpDownBars(context, frame, data, plot);
  context.restore();

  return places;
}

function drawAreas(
  context: CanvasRenderingContext2D,
  chart: Chart,
  frame: Frame,
  { group, series: allSeries }: GroupData,
  plot: Rect,
): LabelPlace[] {
  const { relief } = frame;

  return getOrder(group, allSeries).flatMap((data) => {
    const { categories, series, spans } = data;
    const look = getLook(chart, group, series);
    const { fill, stroke } = look;
    const places = spans.flatMap((span, index) => {
      const ratio = frame.getCategoryRatio(index, categories.at(index));

      return span && !Number.isNaN(ratio)
        ? [
            {
              bottom: getPoint(frame, plot, ratio, span.start),
              index,
              span,
              top: getPoint(frame, plot, ratio, span.end),
            },
          ]
        : [];
    });

    if (relief) {
      const sorted = places.toSorted((a, b) => a.top.x - b.top.x);

      drawBlock(
        context,
        sorted.map(({ top }) => top),
        sorted.map(({ bottom }) => bottom),
        look,
        relief,
        relief.getLayer(allSeries.indexOf(data)),
      );
    } else {
      context.beginPath();
      places.forEach(({ top }) => context.lineTo(top.x, top.y));
      places
        .toReversed()
        .forEach(({ bottom }) => context.lineTo(bottom.x, bottom.y));
      context.closePath();

      if (fill !== null) {
        context.fillStyle = fill;
        context.fill();
      }
      if (applyStroke(context, stroke)) {
        context.stroke();
      }
    }
    return places.map(({ bottom, index, span, top }) => ({
      data,
      index,
      item: span.item,
      rect: { height: bottom.y - top.y, width: 0, x: top.x, y: top.y },
    }));
  });
}

function drawBars(
  context: CanvasRenderingContext2D,
  chart: Chart,
  frame: Frame,
  { group, series: allSeries }: GroupData,
  plot: Rect,
): LabelPlace[] {
  const { direction, getCategoryRatio, isTurned, relief, slotSize } = frame;
  const { gap, isInDepth, overlap } = group;
  const count = isInDepth ? 1 : allSeries.length;
  const size = slotSize / (count - (count - 1) * overlap + gap);

  const places = getOrder(group, allSeries).flatMap((data) => {
    const rank = isInDepth ? 0 : allSeries.indexOf(data);
    const offset = (gap / 2 + rank * (1 - overlap)) * size - slotSize / 2;

    return data.spans.flatMap((span, index) => {
      const middle = getCategoryRatio(index, data.categories.at(index));

      if (!span || Number.isNaN(middle)) {
        return [];
      }
      const start = middle + direction * offset;
      const first = getPoint(frame, plot, start, span.start);
      const last = getPoint(frame, plot, start + direction * size, span.end);
      const rect = {
        height: Math.abs(last.y - first.y),
        width: Math.abs(last.x - first.x),
        x: Math.min(first.x, last.x),
        y: Math.min(first.y, last.y),
      };

      return [
        {
          data,
          end: isTurned
            ? last.x < first.x
              ? 'left'
              : 'right'
            : last.y > first.y
              ? 'bottom'
              : 'top',
          index,
          item: span.item,
          rect,
        } satisfies LabelPlace,
      ];
    });
  });

  if (relief) {
    return drawBoxes(
      context,
      chart,
      { isTurned, relief },
      { group, series: allSeries },
      places,
    );
  }
  places.forEach(({ data, index, rect }) => {
    const { fill, stroke } = getLook(chart, group, data.series, index);

    if (fill !== null) {
      context.fillStyle = fill;
      context.fillRect(rect.x, rect.y, rect.width, rect.height);
    }
    if (applyStroke(context, stroke) && rect.height * rect.width > 0) {
      context.strokeRect(rect.x, rect.y, rect.width, rect.height);
    }
  });
  return places;
}

/** Draws the bars that others hide before them. */
function drawBoxes(
  context: CanvasRenderingContext2D,
  chart: Chart,
  { isTurned, relief }: Pick<Required<Frame>, 'isTurned' | 'relief'>,
  { group, series }: GroupData,
  places: readonly LabelPlace[],
): LabelPlace[] {
  return places
    .map((place) => ({
      layer: relief.getLayer(series.indexOf(place.data)),
      place,
    }))
    .toSorted((a, b) => {
      const x = a.place.rect.x - b.place.rect.x;
      const y = b.place.rect.y - a.place.rect.y;

      return b.layer.start - a.layer.start || (isTurned ? y || x : x || y);
    })
    .map(({ layer, place }) => {
      const { data, index, rect } = place;
      const look = getLook(chart, group, data.series, index);

      drawBox(context, rect, look, relief, layer);

      return {
        ...place,
        rect: { ...rect, ...shift(rect, relief.depth, layer.start) },
      };
    });
}

function drawLines(
  context: CanvasRenderingContext2D,
  chart: Chart,
  frame: Frame,
  { group, series: allSeries }: GroupData,
  plot: Rect,
): LabelPlace[] {
  const { relief } = frame;

  return getOrder(group, allSeries).flatMap((data) => {
    const { categories, series, spans } = data;
    const places = spans.flatMap((span, index) => {
      const ratio = frame.getCategoryRatio(index, categories.at(index));

      return span && !Number.isNaN(ratio)
        ? [{ index, point: getPoint(frame, plot, ratio, span.end), span }]
        : [];
    });

    const look = getLook(chart, group, series);
    const getPointLook = (index: number): Look =>
      series.points.has(index) ? getLook(chart, group, series, index) : look;

    if (relief) {
      const layer = relief.getLayer(allSeries.indexOf(data));

      places.slice(1).forEach(({ index, point }, rank) => {
        const previous = places[rank];

        if (index === previous.index + 1 || chart.blanks === 'span') {
          drawRibbon(
            context,
            [previous.point, point],
            getPointLook(index),
            relief,
            layer,
          );
        }
      });
      return places.map(({ index, point, span }) => ({
        data,
        index,
        item: span.item,
        rect: {
          ...shift(point, relief.depth, layer.start),
          height: 0,
          width: 0,
        },
      }));
    }
    let stroke: ResolvedStroke | undefined;

    context.lineJoin = 'round';
    context.beginPath();

    places.forEach(({ index, point }, rank) => {
      const previous = places[rank - 1];
      const { stroke: pointStroke } = getPointLook(index);

      if (
        rank === 0 ||
        (index !== previous.index + 1 && chart.blanks !== 'span')
      ) {
        context.moveTo(point.x, point.y);
        return;
      }
      // The line to a point can have its own look
      if (stroke !== pointStroke) {
        if (stroke && applyStroke(context, stroke)) {
          context.stroke();
        }
        stroke = pointStroke;
        context.beginPath();
        context.moveTo(previous.point.x, previous.point.y);
      }
      if (series.isSmooth) {
        const before = (places[rank - 2] ?? previous).point;
        const after = (places[rank + 1] ?? places[rank]).point;

        context.bezierCurveTo(
          previous.point.x + (point.x - before.x) / 6,
          previous.point.y + (point.y - before.y) / 6,
          point.x - (after.x - previous.point.x) / 6,
          point.y - (after.y - previous.point.y) / 6,
          point.x,
          point.y,
        );
      } else {
        context.lineTo(point.x, point.y);
      }
    });
    if (stroke && applyStroke(context, stroke)) {
      context.stroke();
    }
    places.forEach(({ index, point }) => {
      drawMarker(context, getPointLook(index).marker, point);
    });
    return places.map(({ index, point, span }) => ({
      data,
      index,
      item: span.item,
      rect: { ...point, height: 0, width: 0 },
    }));
  });
}

/** Of the drawing: the first series is in front of the others. */
function getOrder(
  { isInDepth }: ChartGroup,
  series: readonly SeriesData[],
): readonly SeriesData[] {
  return isInDepth ? series.toReversed() : series;
}
