import { type Rect } from '../../components/Grid/helpers/view';
import { getLineHeight } from '../../store/utils/text';
import { type ChartItem, type ChartReader } from '../getReader';
import { type Chart, type ChartAxis, type ChartGroup } from '../types';
import { createScale, type Scale } from './createScale';
import { createSlots } from './createSlots';
import { getSpans, type SeriesData } from './getSpans';
import {
  type AxisLabels,
  type LabelSource,
  layoutLabels,
} from './layoutLabels';
import {
  createTextBlock,
  type FormatNumber,
  getTitleText,
  type TextBlock,
} from './texts';

/** An axis with its place around the plot. */
export type AxisLayout = {
  axis: ChartAxis;
  /** Place of its line along the other axis. */
  crossRatio: number;
  /** Whether its labels are at the top or at the right. */
  isFar: boolean;
  isHorizontal: boolean;
  labels?: AxisLabels;
  /** Places of its marks and of its grid lines. */
  marks: readonly number[];
  title?: TextBlock;
};

/** The groups that share their axes. */
export type Frame = {
  axes: readonly AxisLayout[];
  /** Of the categories along their axis. */
  direction: -1 | 1;
  /** Middle of a category, or place of a value along the first axis of a scatter chart. */
  getCategoryRatio: (index: number, category: ChartItem | undefined) => number;
  groups: readonly GroupData[];
  /** Whether the bars go from left to right. */
  isTurned: boolean;
  /** Share of the axis that a category takes. */
  slotSize: number;
  valueScale: Scale;
};

export type GroupData = {
  group: ChartGroup;
  series: readonly SeriesData[];
};

export type PlotOptions = {
  /** Room for the plot with its labels. */
  area: Rect;
  formatNumber: FormatNumber;
  read: ChartReader;
  /** Of the whole chart. */
  size: { height: number; width: number };
  usesDates1904: boolean;
};

type FrameOptions = PlotOptions & { plot: Rect };

const FIRST_TICK_COUNT = 5;
/** Between the axis, its labels and its title. */
export const AXIS_GAP = 6;

const PASS_COUNT = 3;
/** Whatever the size of the labels. */
const PLOT_MIN = 20;
/** Height of the division of an axis, in lines of text. */
const TICK_LINES = 1.7;
const TICK_COUNT_MAX = 10;

/** Finds the size of the plot, which depends on its labels, which depend on it. */
export function layoutPlot(
  chart: Chart,
  options: PlotOptions,
): { frames: Frame[]; plot: Rect } {
  const { area, size } = options;
  const { layout } = chart.plot;
  const manualRect =
    layout?.height && layout.width
      ? {
          height: layout.height * size.height,
          width: layout.width * size.width,
          x: layout.x * size.width,
          y: layout.y * size.height,
        }
      : undefined;
  const pairs = createPairs(chart, options.read);
  const createFrames = (plot: Rect): Frame[] =>
    pairs.map((pair) => createFrame(pair, { ...options, plot }));

  if (manualRect && layout?.isInner) {
    return { frames: createFrames(manualRect), plot: manualRect };
  }
  let plot = manualRect ?? area;
  let frames = createFrames(plot);

  for (let pass = 1; pass < PASS_COUNT; pass++) {
    plot = shrink(manualRect ?? area, plot, frames);
    frames = createFrames(plot);
  }
  return { frames, plot };
}

function createFrame(
  { categoryAxis, groups, valueAxis }: ReturnType<typeof createPairs>[number],
  options: FrameOptions,
): Frame {
  const { area, formatNumber, plot, read, usesDates1904 } = options;
  const isScatter = groups[0].group.kind === 'scatter';
  const isTurned = groups.some(({ group }) => group.isHorizontal);
  const hasBars = groups.some(({ group }) => group.kind === 'bar');
  const hasZero = hasBars || groups.some(({ group }) => group.kind === 'area');
  const isPercent = groups.every(
    ({ group }) => group.grouping === 'percentStacked',
  );
  const allSeries = groups.flatMap(({ series }) => series);
  const categories =
    allSeries.find((item) => item.categories.length > 0)?.categories ?? [];
  const firstSeries = allSeries.at(0)?.series;
  const valueFormat =
    valueAxis?.format ?? (isPercent ? '0%' : read(firstSeries?.values).format);
  const categoryFormat =
    categoryAxis?.format ?? read(firstSeries?.categories).format;
  const axes: AxisLayout[] = [];
  const getLength = (isHorizontal: boolean): number =>
    isHorizontal ? plot.width : plot.height;

  function addAxis(
    axis: ChartAxis | undefined,
    isHorizontal: boolean,
    crossRatio: number,
    isOtherReversed: boolean,
    marks: readonly number[],
    source: LabelSource,
    slotSize: number,
  ): void {
    if (!axis) {
      return;
    }
    const { isDeleted, labelPosition, title } = axis;
    const isFar =
      labelPosition === 'high' || labelPosition === 'low'
        ? (labelPosition === 'high') !== isOtherReversed
        : crossRatio > 0.999;

    axes.push({
      axis,
      crossRatio,
      isFar,
      isHorizontal,
      labels:
        isDeleted || labelPosition === 'none'
          ? undefined
          : layoutLabels(source, axis, {
              isHorizontal,
              maxSize: (isHorizontal ? area.height : area.width) * 0.4,
              slotLength: slotSize * getLength(isHorizontal),
            }),
      marks,
      title:
        title && !isDeleted
          ? createTextBlock(
              getTitleText(read, title, 'Axis Title'),
              title.font,
              getLength(isHorizontal),
            )
          : undefined,
    });
  }

  function addValueAxis(
    axis: ChartAxis | undefined,
    isHorizontal: boolean,
    crossRatio: number,
    isOtherReversed: boolean,
    { getRatio, ticks }: Scale,
    format: string,
  ): void {
    const marks = ticks.map(getRatio);

    addAxis(
      axis,
      isHorizontal,
      crossRatio,
      isOtherReversed,
      marks,
      {
        count: ticks.length,
        getRatio: (index) => marks[index],
        getText: (index) => formatNumber(ticks[index], format),
      },
      ticks.length > 1 ? Math.abs(marks[1] - marks[0]) : 1,
    );
  }

  function createAxisScale(
    axis: ChartAxis | undefined,
    values: number[],
    isHorizontal: boolean,
    format: string,
  ): Scale {
    const isShare = isPercent && axis === valueAxis;
    const create = (tickCount: number): Scale =>
      createScale(values, {
        hasZero: hasZero && axis === valueAxis,
        isReversed: axis?.isReversed ?? false,
        logBase: axis?.logBase,
        max: axis?.max ?? (isShare ? 1 : undefined),
        min:
          axis?.min ??
          (isShare ? (values.some((value) => value < 0) ? -1 : 0) : undefined),
        step: axis?.step,
        tickCount: Math.min(Math.max(Math.floor(tickCount), 1), TICK_COUNT_MAX),
      });

    if (!axis) {
      return create(FIRST_TICK_COUNT);
    }
    const { font } = axis;
    const labelLength = isHorizontal
      ? Math.max(
          ...create(FIRST_TICK_COUNT).ticks.map(
            (tick) => createTextBlock(formatNumber(tick, format), font).width,
          ),
        ) +
        2 * AXIS_GAP
      : getLineHeight(font) * TICK_LINES;

    return create(getLength(isHorizontal) / labelLength);
  }

  const valueScale = createAxisScale(
    valueAxis,
    allSeries.flatMap(({ spans }) =>
      spans.flatMap((span) => (span ? [span.end] : [])),
    ),
    isTurned,
    valueFormat,
  );

  if (isScatter) {
    const scale = createAxisScale(
      categoryAxis,
      allSeries.flatMap((item) =>
        item.spans.map((_, index) => getX(index, item.categories.at(index))),
      ),
      true,
      categoryFormat,
    );

    addValueAxis(
      categoryAxis,
      true,
      getCrossRatio(categoryAxis, valueScale),
      valueAxis?.isReversed ?? false,
      scale,
      categoryFormat,
    );
    addValueAxis(
      valueAxis,
      false,
      getCrossRatio(valueAxis, scale),
      categoryAxis?.isReversed ?? false,
      valueScale,
      valueFormat,
    );
    return {
      axes,
      direction: 1,
      getCategoryRatio: (index, category) =>
        scale.getRatio(getX(index, category)),
      groups,
      isTurned,
      slotSize: 0,
      valueScale,
    };
  }
  const slots = createSlots(
    categories,
    Math.max(0, ...allSeries.map(({ spans }) => spans.length)),
    categoryAxis?.dateUnit,
    (value, item) =>
      item && !categoryAxis?.format
        ? item.text
        : formatNumber(value, categoryFormat),
    usesDates1904,
  );
  const isReversed = categoryAxis?.isReversed ?? false;
  // Without them, the first and the last points are at the ends of the axis
  const hasMargins =
    hasBars || slots.count === 1 || (valueAxis?.hasMiddlePoints ?? true);
  const slotSize = 1 / (hasMargins ? slots.count : slots.count - 1);
  const getSlotRatio = (slot: number): number => {
    const ratio = (slot + (hasMargins ? 0.5 : 0)) * slotSize;

    return isReversed ? 1 - ratio : ratio;
  };
  const crossing =
    valueAxis?.crossing === 'max'
      ? 1
      : typeof valueAxis?.crossing === 'number'
        ? Math.min(Math.max((valueAxis.crossing - 1) * slotSize, 0), 1)
        : 0;

  addAxis(
    categoryAxis,
    !isTurned,
    getCrossRatio(categoryAxis, valueScale),
    valueAxis?.isReversed ?? false,
    slotSize * getLength(!isTurned) < AXIS_GAP
      ? []
      : Array.from({ length: slots.count + (hasMargins ? 1 : 0) }, (_, slot) =>
          getSlotRatio(slot - (hasMargins ? 0.5 : 0)),
        ),
    { count: slots.count, getRatio: getSlotRatio, getText: slots.getText },
    slotSize,
  );
  addValueAxis(
    valueAxis,
    isTurned,
    isReversed ? 1 - crossing : crossing,
    isReversed,
    valueScale,
    valueFormat,
  );
  return {
    axes,
    direction: isReversed ? -1 : 1,
    getCategoryRatio: (index) => getSlotRatio(slots.getSlot(index) ?? NaN),
    groups,
    isTurned,
    slotSize,
    valueScale,
  };
}

function createPairs({ axes, blanks, groups }: Chart, read: ChartReader) {
  const pairs = new Map<
    string,
    {
      categoryAxis?: ChartAxis;
      groups: GroupData[];
      valueAxis?: ChartAxis;
    }
  >();

  for (const group of groups) {
    if (group.kind === 'doughnut' || group.kind === 'pie') {
      continue;
    }
    const groupAxes = group.axisIds.flatMap((id) => axes.get(id) ?? []);
    const isScatter = group.kind === 'scatter';
    const categoryAxis = groupAxes.find((axis) =>
      isScatter ? axis.isHorizontal : !axis.isValue,
    );
    const valueAxis = groupAxes.find(
      (axis) => axis !== categoryAxis && axis.isValue,
    );
    const key = `${isScatter} ${group.axisIds.join(' ')}`;
    const pair = pairs.get(key) ?? { categoryAxis, groups: [], valueAxis };

    pair.groups.push({ group, series: getSpans(group, blanks, read) });
    pairs.set(key, pair);
  }
  return [...pairs.values()];
}

/** Room that an axis takes out of the plot. */
function getAxisSize({ labels, title }: AxisLayout): number {
  return (
    (labels && labels.size > 0 ? labels.size + AXIS_GAP : 0) +
    (title ? title.height + AXIS_GAP : 0)
  );
}

/** Place of an axis along the one of the values that it crosses. */
function getCrossRatio(
  axis: ChartAxis | undefined,
  { getRatio, max, min }: Scale,
): number {
  const crossing = axis?.crossing ?? 'auto';

  return getRatio(
    crossing === 'max'
      ? max
      : crossing === 'min'
        ? min
        : Math.min(Math.max(crossing === 'auto' ? 0 : crossing, min), max),
  );
}

/** The points without a number are placed by their rank. */
function getX(index: number, category: ChartItem | undefined): number {
  return category?.value ?? index + 1;
}

/** The part of an area that the axes leave. */
function shrink(area: Rect, plot: Rect, frames: readonly Frame[]): Rect {
  const margins = { bottom: 0, left: 0, right: 0, top: 0 };

  for (const layout of frames.flatMap(({ axes }) => axes)) {
    const { axis, crossRatio, isFar, isHorizontal } = layout;
    const side = isHorizontal
      ? isFar
        ? 'top'
        : 'bottom'
      : isFar
        ? 'right'
        : 'left';
    // The labels beside a line that is inside the plot take less room
    const distance =
      axis.labelPosition === 'nextTo'
        ? (isFar ? 1 - crossRatio : crossRatio) *
          (isHorizontal ? plot.height : plot.width)
        : 0;

    margins[side] = Math.max(margins[side], getAxisSize(layout) - distance);
  }
  // The first and the last labels go over the ends of their axis
  for (const { isHorizontal, labels } of frames.flatMap(({ axes }) => axes)) {
    if (isHorizontal && labels?.angle === 0) {
      labels.blocks.forEach(({ block, ratio }) => {
        const getOverflow = (share: number): number =>
          block.width / 2 - share * plot.width;

        margins.left = Math.max(margins.left, getOverflow(ratio));
        margins.right = Math.max(margins.right, getOverflow(1 - ratio));
      });
    }
  }
  const { bottom, left, right, top } = margins;

  return {
    height: Math.max(area.height - top - bottom, PLOT_MIN),
    width: Math.max(area.width - left - right, PLOT_MIN),
    x: area.x + left,
    y: area.y + top,
  };
}
