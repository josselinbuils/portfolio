import { type ChartItem } from '../getReader';
import { type TrendLine } from '../types';
import {
  fitTrend,
  getMovingAverage,
  type Trend,
  type TrendPoint,
} from './fitTrend';
import { type SeriesData } from './getSpans';

export type TrendCurve = {
  points: readonly TrendPoint[];
  /** Undefined for a moving average, which has no equation. */
  trend?: Trend;
  trendLine: TrendLine;
};

const STEP_COUNT = 100;

/** The trend lines of a series that its points allow, as points that are close to each other. */
export function getTrendCurves(
  { categories, series, spans }: SeriesData,
  getX: (index: number, category: ChartItem | undefined) => number | undefined,
): TrendCurve[] {
  if (series.trendLines.length === 0) {
    return [];
  }
  const points = spans.flatMap((span, index) => {
    const x = getX(index, categories.at(index));

    return span && x !== undefined ? [{ x, y: span.end }] : [];
  });
  const [first, last] = points.reduce(
    ([min, max], { x }) => [Math.min(min, x), Math.max(max, x)],
    [Infinity, -Infinity],
  );

  return series.trendLines.flatMap((trendLine): TrendCurve[] => {
    const { backward, forward, kind, period } = trendLine;

    if (kind === 'movingAverage') {
      return [{ points: getMovingAverage(points, period), trendLine }];
    }
    const trend = fitTrend(points, trendLine);

    if (!trend) {
      return [];
    }
    const { getY } = trend;
    const start = Number.isFinite(getY(first - backward))
      ? first - backward
      : first;
    const step = (last + forward - start) / STEP_COUNT;

    return [
      {
        points: Array.from({ length: STEP_COUNT + 1 }, (_, index) => {
          const x = start + index * step;

          return { x, y: getY(x) };
        }),
        trend,
        trendLine,
      },
    ];
  });
}
