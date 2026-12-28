import { type Rect } from '../../components/Grid/helpers/view';
import { type ChartItem, type ChartReader } from '../getReader';
import { type ChartGroup, type ChartLabels } from '../types';
import { type SeriesData } from './getSpans';
import {
  createTextBlock,
  drawTextBlock,
  type FormatNumber,
  getSeriesName,
  type TextBlock,
} from './texts';

export type Label = {
  block: TextBlock;
  /** From its usual place, in pixels. */
  offset: { x: number; y: number };
  position: string | undefined;
};

export type LabelOptions = {
  formatNumber: FormatNumber;
  read: ChartReader;
  /** Of the whole chart. */
  size: { height: number; width: number };
};

/** Where a point is drawn. */
export type LabelPlace = {
  data: SeriesData;
  /** Side of a bar that is away from the axis. */
  end?: 'bottom' | 'left' | 'right' | 'top';
  index: number;
  item: ChartItem;
  rect: Rect;
  /** Of the total, for a slice. */
  share?: number;
};

/** In the words of the format. */
const DIRECTIONS: Record<string, readonly [x: number, y: number]> = {
  b: [0, 1],
  bottom: [0, 1],
  ctr: [0, 0],
  l: [-1, 0],
  left: [-1, 0],
  r: [1, 0],
  right: [1, 0],
  t: [0, -1],
  top: [0, -1],
};
const GAP = 4;
/** Share of the chart that a label takes at most, unless it is a small one. */
const WIDTH_MAX = 0.25;
const WIDTH_MIN = 100;

/** Undefined if the point shows nothing. */
export function createLabel(
  place: Omit<LabelPlace, 'rect'>,
  options: LabelOptions,
): Label | undefined {
  const { labels, text } = getLabelText(place, options) ?? {};
  const { size } = options;

  return labels && text
    ? {
        block: createTextBlock(
          text,
          labels.font,
          Math.max(size.width * WIDTH_MAX, WIDTH_MIN),
        ),
        offset: {
          x: labels.offset.x * size.width,
          y: labels.offset.y * size.height,
        },
        position: labels.position,
      }
    : undefined;
}

/** Of all but the slices. */
export function drawLabels(
  context: CanvasRenderingContext2D,
  { grouping, kind }: ChartGroup,
  places: readonly LabelPlace[],
  options: LabelOptions,
): void {
  const defaultPosition =
    kind === 'bar' ? (grouping === 'clustered' ? 'outEnd' : 'ctr') : 'r';

  for (const place of places) {
    const label = createLabel(place, options);

    if (!label) {
      continue;
    }
    const { block, offset, position = defaultPosition } = label;
    const { end = 'top', rect } = place;
    const isInside = position === 'inEnd' || position === 'inBase';
    // From the middle of the point to the side where the label is
    const [endX, endY] = DIRECTIONS[end];
    const side = position === 'inBase' ? -1 : 1;
    const [x, y] =
      kind === 'area'
        ? DIRECTIONS.ctr
        : position === 'outEnd' || isInside
          ? [endX * side, endY * side]
          : (DIRECTIONS[position] ?? DIRECTIONS.r);
    const sense = isInside ? -1 : 1;

    drawTextBlock(
      context,
      block,
      offset.x +
        rect.x +
        rect.width / 2 +
        x * (rect.width / 2 + sense * (GAP + block.width / 2)),
      offset.y +
        rect.y +
        rect.height / 2 +
        y * (rect.height / 2 + sense * (GAP / 2 + block.height / 2)),
    );
  }
}

export function getLabelText(
  { data, index, item, share }: Omit<LabelPlace, 'rect'>,
  { formatNumber, read }: Pick<LabelOptions, 'formatNumber' | 'read'>,
): { labels: ChartLabels; text: string } | undefined {
  const { categories, series, sizes } = data;
  const labels = series.pointLabels.has(index)
    ? series.pointLabels.get(index)
    : series.labels;

  if (!labels) {
    return undefined;
  }
  const { format, separator, shown, text } = labels;
  const texts: Record<ChartLabels['shown'][number], () => string> = {
    category: () => categories.at(index)?.text ?? String(index + 1),
    percent: () =>
      share === undefined
        ? ''
        : formatNumber(
            share,
            format === undefined || shown.includes('value') ? '0%' : format,
          ),
    series: () => getSeriesName(read, series),
    size: () => sizes.at(index)?.text ?? '',
    value: () =>
      format === undefined || item.value === undefined
        ? item.text
        : formatNumber(item.value, format),
  };

  return {
    labels,
    text:
      text ??
      shown
        .map((part) => texts[part]())
        .filter(Boolean)
        .join(separator),
  };
}
