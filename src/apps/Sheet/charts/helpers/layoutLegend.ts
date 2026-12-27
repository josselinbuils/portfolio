import { type Rect } from '../../components/Grid/helpers/view';
import { type ChartReader } from '../getReader';
import { type Chart, type ChartGroup, type ChartLegend } from '../types';
import { getLook, type Look } from './looks';
import { createTextBlock, getSeriesName, type TextBlock } from './texts';

export type LegendEntry = {
  block: TextBlock;
  hasLine: boolean;
  look: Look;
  /** Start of its key, at the middle of its height. */
  x: number;
  y: number;
};

/** Of the key of an entry. */
export const LEGEND_KEY = { gap: 5, line: 26, square: 8 };

const ENTRY_GAP = 12;
const LINE_GAP = 3;
/** Share of the chart that it takes at most. */
const PART_MAX = { height: 0.4, width: 0.45 };

/** Places the entries in lines, or in a column at the left or at the right. */
export function layoutLegend(
  chart: Chart,
  legend: ChartLegend,
  read: ChartReader,
  area: Rect,
  size: { height: number; width: number },
): { entries: LegendEntry[]; rect: Rect } {
  const { layout, position } = legend;
  const isColumn = position === 'left' || position === 'right';
  const width =
    layout?.width === undefined
      ? isColumn && !layout
        ? area.width * PART_MAX.width
        : area.width
      : layout.width * size.width;
  const maxHeight =
    layout?.height === undefined
      ? area.height * (isColumn ? 1 : PART_MAX.height)
      : layout.height * size.height;
  const contents = getEntries(chart, read).filter(
    (_, index) => !legend.hiddenEntries.has(index),
  );

  if (isColumn && isStackedUp(chart)) {
    contents.reverse();
  }
  const lines: (Omit<LegendEntry, 'x' | 'y'> & { width: number })[][] = [];
  let lineWidth = Infinity;

  for (const { group, look, text } of contents) {
    const hasLine = group.kind === 'line' || group.kind === 'scatter';
    const keyWidth =
      (hasLine ? LEGEND_KEY.line : LEGEND_KEY.square) + LEGEND_KEY.gap;
    const block = createTextBlock(text, legend.font, width - keyWidth, 1);
    const entry = { block, hasLine, look, width: keyWidth + block.width };

    if (isColumn || lineWidth + ENTRY_GAP + entry.width > width) {
      lines.push([]);
      lineWidth = -ENTRY_GAP;
    }
    lines.at(-1)?.push(entry);
    lineWidth += ENTRY_GAP + entry.width;
  }
  const lineHeight =
    (contents.length > 0 ? lines[0][0].block.height : 0) + LINE_GAP;
  const shownLines = lines.slice(
    0,
    Math.max(Math.floor(maxHeight / lineHeight), 1),
  );
  const widths = shownLines.map((line) =>
    line.reduce((sum, entry) => sum + entry.width + ENTRY_GAP, -ENTRY_GAP),
  );
  const contentWidth = Math.max(0, ...widths);
  const height = shownLines.length * lineHeight;
  const rect = layout
    ? {
        height: layout.height === undefined ? height : maxHeight,
        width: layout.width === undefined ? contentWidth : width,
        x: layout.x * size.width,
        y: layout.y * size.height,
      }
    : {
        height,
        width: contentWidth,
        x: isColumn
          ? position === 'left'
            ? area.x
            : area.x + area.width - contentWidth
          : area.x + (area.width - contentWidth) / 2,
        y: isColumn
          ? area.y + (area.height - height) / 2
          : position === 'top'
            ? area.y
            : area.y + area.height - height,
      };

  return {
    entries: shownLines.flatMap((line, index) => {
      let x = rect.x + (isColumn ? 0 : (rect.width - widths[index]) / 2);

      return line.map(({ width: entryWidth, ...entry }) => {
        const start = x;
        x += entryWidth + ENTRY_GAP;

        return {
          ...entry,
          x: start,
          y: rect.y + (rect.height - height) / 2 + (index + 0.5) * lineHeight,
        };
      });
    }),
    rect,
  };
}

/** One per series, or per point when each one has its own color. */
function getEntries(
  chart: Chart,
  read: ChartReader,
): { group: ChartGroup; look: Look; text: string }[] {
  return chart.groups.flatMap((group) => {
    const [firstSeries] = group.series;

    if (group.variesColors && group.series.length > 0) {
      const categories = read(firstSeries.categories).items;

      return read(firstSeries.values).items.map((_, index) => ({
        group,
        look: getLook(chart, group, firstSeries, index),
        text: categories.at(index)?.text ?? String(index + 1),
      }));
    }
    return group.series.map((series) => ({
      group,
      look: getLook(chart, group, series),
      text: getSeriesName(read, series),
    }));
  });
}

/** Whether the first series is at the bottom. */
function isStackedUp({ groups }: Chart): boolean {
  return groups.every(
    ({ grouping, isHorizontal, kind }) =>
      grouping !== 'clustered' &&
      !isHorizontal &&
      (kind === 'area' || kind === 'bar'),
  );
}
