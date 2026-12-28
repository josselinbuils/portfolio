import { type Rect } from '../../components/Grid/helpers/view';
import { type Chart, type ChartGroup } from '../types';
import { createLabel, type LabelOptions } from './drawLabels';
import { drawPieWalls } from './drawPieWalls';
import { getSpans } from './getSpans';
import { applyStroke, getLook } from './looks';
import { drawTextBlock } from './texts';

export const LABEL_GAP = 4;
/** Share of the room that the pie keeps, whatever the size of the labels. */
const PART_MIN = 0.4;
/** Thickness of a pie in relief that is seen from its side, as a share of its radius. */
const THICKNESS = 0.35;
/** Of the height of a pie in relief, as a share of its width. */
const TILT_MIN = 0.25;

/** Draws a pie, or the rings of a doughnut from its first series at the center. */
export function drawPies(
  context: CanvasRenderingContext2D,
  chart: Chart,
  group: ChartGroup,
  { height, width, x: left, y: top }: Rect,
  options: LabelOptions,
): void {
  const isPie = group.kind === 'pie';
  const allSeries = getSpans(group, chart.blanks, options.read);
  const rings = isPie ? allSeries.slice(0, 1) : allSeries;
  const { over } = chart.relief?.turns ?? { over: 90 };
  const tilt = Math.max(Math.sin((over * Math.PI) / 180), TILT_MIN);
  const wall = Math.sqrt(1 - tilt ** 2) * THICKNESS;
  // From the center to the edge of the pie, and to the bottom of its wall
  const room = Math.min(height / (2 * tilt + wall), width / 2);
  const center = { x: left + width / 2, y: top + height / 2 };
  const slices = rings.flatMap((data, ring) => {
    const values = data.spans.map((span) => Math.abs(span?.end ?? 0));
    const total = values.reduce((sum, value) => sum + value, 0);
    let end =
      ((chart.relief?.turns.around ?? group.firstAngle) / 180 - 0.5) * Math.PI;

    return values.flatMap((value, index) => {
      const item = data.spans[index]?.item;
      const start = end;
      const share = value / total;

      if (!item || !share) {
        return [];
      }
      end += share * 2 * Math.PI;

      const label = createLabel({ data, index, item, share }, options);
      const isOutside =
        isPie &&
        label !== undefined &&
        (label.position === 'outEnd' ||
          (['bestFit', undefined].includes(label.position) &&
            share * 2 * Math.PI * room * 0.7 < label.block.width));

      return [
        {
          end,
          explosion:
            data.series.points.get(index)?.explosion ??
            data.series.explosion ??
            0,
          isOutside,
          label,
          look: getLook(chart, group, data.series, index),
          ring,
          start,
        },
      ];
    });
  });
  // The labels are around the place that the file gives to the pie, if any
  const labelledSlices = chart.plot.layout?.isInner ? [] : slices;
  const radius =
    Math.max(
      Math.min(
        room,
        ...labelledSlices.flatMap(({ end, isOutside, label, start }) => {
          const middle = (start + end) / 2;

          return isOutside && label
            ? [
                getRadius(width, label.block.width, Math.cos(middle)),
                getRadius(height, label.block.height, Math.sin(middle) * tilt),
              ]
            : [];
        }),
      ),
      room * PART_MIN,
    ) /
    (1 + Math.max(0, ...slices.map(({ explosion }) => explosion)));
  const holeRadius = isPie ? 0 : radius * group.holeSize;
  const thickness = (radius - holeRadius) / Math.max(rings.length, 1);

  const placedSlices = slices.map((slice) => {
    const middle = (slice.start + slice.end) / 2;

    return {
      ...slice,
      cosine: Math.cos(middle),
      // The labels around it are under the wall
      drop: Math.max(Math.sin(middle), 0) * wall * radius,
      sine: Math.sin(middle) * tilt,
      x: center.x + Math.cos(middle) * slice.explosion * radius,
      y:
        center.y +
        Math.sin(middle) * tilt * slice.explosion * radius -
        (wall * radius) / 2,
    };
  });

  if (wall > 0) {
    drawPieWalls(context, placedSlices, { radius, tilt, wall: wall * radius });
  }

  for (const { end, look, ring, start, x, y } of placedSlices) {
    const inner = holeRadius + ring * thickness;

    context.beginPath();
    context.ellipse(
      x,
      y,
      inner + thickness,
      (inner + thickness) * tilt,
      0,
      start,
      end,
    );

    if (inner > 0) {
      context.arc(x, y, inner, end, start, true);
    } else if (end - start < 2 * Math.PI - 1e-6) {
      context.lineTo(x, y);
    }
    context.closePath();

    if (look.fill !== null) {
      context.fillStyle = look.fill;
      context.fill();
    }
    context.lineJoin = 'round';

    if (applyStroke(context, look.stroke)) {
      context.stroke();
    }
  }
  for (const slice of placedSlices) {
    const { cosine, drop, isOutside, label, ring, sine, x, y } = slice;

    if (!label) {
      continue;
    }
    const { block, offset, position } = label;
    const halfHeight = block.height / 2;
    const halfWidth = block.width / 2;
    const distance = isOutside
      ? radius + LABEL_GAP
      : !isPie
        ? holeRadius + (ring + 0.5) * thickness
        : position === 'inEnd'
          ? radius - LABEL_GAP - Math.hypot(halfWidth, halfHeight)
          : radius * (position === 'ctr' ? 0.5 : 0.65);

    drawTextBlock(
      context,
      block,
      offset.x + x + cosine * distance + (isOutside ? cosine * halfWidth : 0),
      offset.y +
        y +
        sine * distance +
        (isOutside ? (sine / tilt) * halfHeight + drop : 0),
    );
  }
}

/** Of a pie that leaves room to a label beside it, along one of the directions. */
export function getRadius(room: number, size: number, ratio: number): number {
  return (room - size) / 2 / Math.abs(ratio) - size / 2 - LABEL_GAP;
}
