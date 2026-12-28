import { type Rect } from '../../components/Grid/helpers/view';
import { getLineHeight } from '../../store/utils/text';
import { type ChartReader } from '../getReader';
import { type Chart, type ChartRelief } from '../types';
import { type GroupData } from './layoutPlot';
import { createTextBlock, getSeriesName, type TextBlock } from './texts';

/** Part of the depth of a chart that a series takes, from 0 at the front. */
export type Layer = { end: number; start: number };

export type ReliefLayout = {
  /** From the front of the plot to its back, to the right and to the top, in pixels. */
  depth: { x: number; y: number };
  getLayer: (rank: number) => Layer;
  /** Names of the series that are behind each other. */
  labels: readonly { block: TextBlock; place: number }[];
  relief: ChartRelief;
};

const GAP = 6;
/** Of the room, for the depth and for the names. */
const PART_MAX = 0.25;

/** The part of an area that the front of the plot takes. */
export function getFront(
  { depth, labels }: Pick<ReliefLayout, 'depth' | 'labels'>,
  { height, width, x, y }: Rect,
): Rect {
  const labelsWidth =
    labels.length > 0
      ? Math.max(...labels.map(({ block }) => block.width)) + GAP
      : 0;

  return {
    height: height - depth.y,
    width: width - depth.x - labelsWidth,
    x,
    y: y + depth.y,
  };
}

/** Gives a depth to a chart as if it was seen from its upper right corner, so that its values stay easy to read. */
export function layoutRelief(
  { axes, relief }: Pick<Chart, 'axes' | 'relief'>,
  groups: readonly GroupData[] | undefined,
  area: Rect,
  read: ChartReader,
): ReliefLayout | undefined {
  const { group, series = [] } = groups?.[0] ?? {};

  if (!relief || !group) {
    return undefined;
  }
  const { gap, gapDepth, grouping, isHorizontal, isInDepth, kind } = group;
  const layerCount = isInDepth ? Math.max(series.length, 1) : 1;
  const categoryCount = Math.max(1, ...series.map(({ spans }) => spans.length));
  // In widths of a bar, which are also the ones of its depth
  const categorySize =
    kind === 'bar'
      ? (isInDepth || grouping !== 'clustered' ? 1 : series.length) + gap
      : 1;
  const length =
    ((isHorizontal ? area.height : area.width) *
      relief.depth *
      layerCount *
      (1 + gapDepth)) /
    (categoryCount * categorySize);
  const [across, up] = [relief.turns.around, relief.turns.over].map(
    (angle) => length * Math.abs(Math.sin((angle * Math.PI) / 180)),
  );
  const ratio = Math.min(
    1,
    (area.width * PART_MAX) / across,
    (area.height * PART_MAX) / up,
  );
  const depth = { x: across * ratio, y: up * ratio };
  const axis = group.axisIds
    .map((id) => axes.get(id))
    .find((item) => item?.isDepth);
  const lineHeight = axis ? getLineHeight(axis.font) : 0;
  const labelStep = Math.ceil(lineHeight / (depth.y / layerCount || 1));
  const share = 1 / (1 + gapDepth);

  return {
    depth,
    getLayer: (rank) => {
      const middle = ((isInDepth ? rank : 0) + 0.5) / layerCount;

      return {
        end: middle + share / 2 / layerCount,
        start: middle - share / 2 / layerCount,
      };
    },
    labels:
      axis && isInDepth && !axis.isDeleted && axis.labelPosition !== 'none'
        ? series.flatMap((item, rank) =>
            rank % labelStep === 0
              ? [
                  {
                    block: createTextBlock(
                      getSeriesName(read, item.series),
                      axis.font,
                      area.width * PART_MAX,
                      1,
                    ),
                    place: (rank + 0.5) / layerCount,
                  },
                ]
              : [],
          )
        : [],
    relief,
  };
}
