import { type Chart, type ChartAxis, type ChartGroup } from '../types';
import { createScale, type Scale } from './createScale';
import { type LabelOptions } from './drawLabels';
import { getSpans, type SeriesData } from './getSpans';
import { getLook, type Look } from './looks';

export type Surface = {
  /** Between two values, from the lowest ones. */
  bands: readonly { look: Look; text: string }[];
  formatNumber: (value: number) => string;
  scale: Scale;
  series: readonly SeriesData[];
  valueAxis?: ChartAxis;
};

/** Of the bands, whatever the size of the chart as the legend shows them. */
const TICK_COUNT = 8;

export function readSurface(
  chart: Chart,
  group: ChartGroup,
  { formatNumber, read }: Pick<LabelOptions, 'formatNumber' | 'read'>,
): Surface {
  // The empty cells are at 0, there is no hole
  const series = getSpans(group, 'zero', read);
  const valueAxis = group.axisIds
    .map((id) => chart.axes.get(id))
    .find((axis) => axis?.isValue);
  const format = valueAxis?.format ?? read(group.series.at(0)?.values).format;
  const scale = createScale(
    series.flatMap(({ spans }) => spans.flatMap((span) => span?.end ?? [])),
    {
      hasZero: false,
      isReversed: false,
      margin: 0,
      max: valueAxis?.max,
      min: valueAxis?.min,
      step: valueAxis?.step,
      tickCount: TICK_COUNT,
    },
  );
  const formatTick = (value: number): string => formatNumber(value, format);

  return {
    bands: scale.ticks.slice(1).map((end, index) => {
      const shape = group.bands?.get(index);
      const { fill } = getLook(
        chart,
        { ...group, variesColors: false },
        {
          ...group.series[0],
          fill: shape?.fill ?? undefined,
          index,
          points: new Map(),
          stroke: { color: undefined },
        },
      );

      return {
        look: { fill, stroke: { color: null, width: 1 } },
        text: `${formatTick(scale.ticks[index])}-${formatTick(end)}`,
      };
    }),
    formatNumber: formatTick,
    scale,
    series,
    valueAxis,
  };
}
