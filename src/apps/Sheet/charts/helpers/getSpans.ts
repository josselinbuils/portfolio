import { type ChartItem, type ChartReader } from '../getReader';
import { type Chart, type ChartGroup, type ChartSeries } from '../types';

export type SeriesData = {
  categories: readonly ChartItem[];
  series: ChartSeries;
  /** Only for bubbles. */
  sizes: readonly ChartItem[];
  spans: readonly (Span | undefined)[];
};

/** Values between which a point is drawn. */
export type Span = {
  end: number;
  item: ChartItem;
  /** 0, or the end of the series under it. */
  start: number;
};

/** Puts the series over each other if their group is stacked. The empty cells have no span. */
export function getSpans(
  { grouping, kind, series }: ChartGroup,
  blanks: Chart['blanks'],
  read: ChartReader,
): SeriesData[] {
  const allItems = series.map(({ values }) => read(values).items);
  const isStacked = grouping !== 'clustered';
  const getValue = ({ isText, value }: ChartItem): number | undefined =>
    value ?? (isText || kind === 'area' || blanks === 'zero' ? 0 : undefined);
  /** Of each category. */
  const totals: number[] = [];

  if (grouping === 'percentStacked') {
    for (const items of allItems) {
      items.forEach((item, index) => {
        totals[index] = (totals[index] ?? 0) + Math.abs(getValue(item) ?? 0);
      });
    }
  }
  const negativeEnds: number[] = [];
  const positiveEnds: number[] = [];

  return series.map((item, rank) => ({
    categories: read(item.categories).items,
    series: item,
    sizes: read(item.sizes).items,
    spans: allItems[rank].map((point, index): Span | undefined => {
      const value = getValue(point);

      if (value === undefined) {
        return undefined;
      }
      const size = totals[index] ? value / totals[index] : value;

      if (!isStacked) {
        return { end: size, item: point, start: 0 };
      }
      // Only the bars go on both sides of the axis
      const ends = kind === 'bar' && value < 0 ? negativeEnds : positiveEnds;
      const start = ends[index] ?? 0;
      ends[index] = start + size;

      return { end: ends[index], item: point, start };
    }),
  }));
}
