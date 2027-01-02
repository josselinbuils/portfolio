import { type FunctionComponent } from 'preact';
import { useRef } from 'preact/hooks';

import { useElementSize } from '@/platform/hooks/useElementSize';

import { type Metric, type Reading } from '../../interfaces';
import { CHART_MARGIN } from '../../utils/chartFrame';
import { formatHour, formatMetric, formatTime } from '../../utils/format';
import { getScale } from '../../utils/getScale';
import { getTimeTicks } from '../../utils/getTimeTicks';
import { MAX_VOLTAGE, MIN_VOLTAGE } from '../../utils/voltage';
import classes from './MetricChart.module.css';

/** Without readings for longer, the line stops rather than making them up. */
const GAP_MIN_MS = 5 * 60 * 1000;
const HEIGHT_PX = 132;
const MARGIN = CHART_MARGIN;
const TIME_LABEL_PX = 34;
const TIME_TICK_GAP_PX = 80;
/** A voltage that goes over this is close enough to the highest normal one to compare them. */
const HIGH_VOLTAGE = 245;

export type MetricChartProps = {
  /** When the power stopped by itself. */
  cutTime?: number;
  end: number;
  /** Shared by the charts, so that they can be compared. */
  hoveredTime?: number;
  label: string;
  metric: Metric;
  onHover: (time: number | undefined) => void;
  readings: Reading[];
  start: number;
};

export const MetricChart: FunctionComponent<MetricChartProps> = ({
  cutTime,
  end,
  hoveredTime,
  label,
  metric,
  onHover,
  readings,
  start,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [width] = useElementSize(ref);
  const points = readings.flatMap(({ [metric]: value, time }) =>
    value === undefined ? [] : [{ time, value }],
  );
  const values = points.map(({ value }) => value);
  const limits =
    metric === 'voltage'
      ? [
          { label: 'Lowest normal voltage', value: MIN_VOLTAGE },
          ...(Math.max(...values) > HIGH_VOLTAGE
            ? [{ label: 'Highest normal voltage', value: MAX_VOLTAGE }]
            : []),
        ]
      : [];
  const { max, min, ticks } = getScale(
    [...values, ...limits.map(({ value }) => value)],
    metric !== 'voltage',
  );
  const plotWidth = Math.max(width - MARGIN.left - MARGIN.right, 1);
  const plotHeight = HEIGHT_PX - MARGIN.top - MARGIN.bottom;
  const duration = Math.max(end - start, 1);
  const getX = (time: number) =>
    MARGIN.left + ((time - start) / duration) * plotWidth;
  const getY = (value: number) =>
    MARGIN.top + (1 - (value - min) / (max - min)) * plotHeight;

  const line = points
    .map(({ time, value }, index) => {
      const isNew = index === 0 || time - points[index - 1].time > GAP_MIN_MS;
      return `${isNew ? 'M' : 'L'}${getX(time).toFixed(1)} ${getY(value).toFixed(1)}`;
    })
    .join('');

  const isAtCut = cutTime !== undefined && hoveredTime === undefined;
  const shownPoint = isAtCut
    ? points.findLast(({ time }) => time <= cutTime)
    : hoveredTime === undefined
      ? points.at(-1)
      : getNearest(points, hoveredTime);
  const timeTicks = getTimeTicks(
    start,
    end,
    Math.max(Math.floor(plotWidth / TIME_TICK_GAP_PX), 2),
  ).filter(
    (time) =>
      getX(time) >= MARGIN.left && getX(time) <= width - TIME_LABEL_PX / 2,
  );

  return (
    <figure className={classes.chart} ref={ref}>
      <figcaption>
        {label}
        {shownPoint && (
          <span>
            <strong>{formatMetric(metric, shownPoint.value)}</strong>{' '}
            {isAtCut ? 'at the cut' : `at ${formatTime(shownPoint.time)}`}
          </span>
        )}
      </figcaption>
      {width > 0 && (
        <svg
          aria-label={`${label} during the charge, from ${formatMetric(metric, Math.min(...values))} to ${formatMetric(metric, Math.max(...values))}`}
          height={HEIGHT_PX}
          onPointerDown={handlePointer}
          onPointerLeave={() => onHover(undefined)}
          onPointerMove={handlePointer}
          role="img"
          width={width}
        >
          {ticks.map((tick) => (
            <g key={tick}>
              <line
                className={classes.grid}
                x1={MARGIN.left}
                x2={width - MARGIN.right}
                y1={getY(tick)}
                y2={getY(tick)}
              />
              <text
                dominant-baseline="middle"
                text-anchor="end"
                x={MARGIN.left - 8}
                y={getY(tick)}
              >
                {metric === 'power' ? tick / 1000 : Number(tick.toFixed(1))}
              </text>
            </g>
          ))}
          {timeTicks.map((time) => (
            <text
              key={time}
              text-anchor="middle"
              x={getX(time)}
              y={HEIGHT_PX - 4}
            >
              {formatHour(time)}
            </text>
          ))}
          {limits.map(({ label: limitLabel, value }) => (
            <g className={classes.limit} key={value}>
              <line
                x1={MARGIN.left}
                x2={width - MARGIN.right}
                y1={getY(value)}
                y2={getY(value)}
              />
              <text x={MARGIN.left + 6} y={getY(value) - 6}>
                {limitLabel}, {formatMetric('voltage', value)}
              </text>
            </g>
          ))}
          <path className={classes.line} d={line} />
          {cutTime !== undefined && (
            <line
              className={classes.cut}
              x1={getX(cutTime)}
              x2={getX(cutTime)}
              y1={0}
              y2={MARGIN.top + plotHeight}
            />
          )}
          {shownPoint && (
            <>
              {hoveredTime !== undefined && (
                <line
                  className={classes.crosshair}
                  x1={getX(shownPoint.time)}
                  x2={getX(shownPoint.time)}
                  y1={MARGIN.top}
                  y2={MARGIN.top + plotHeight}
                />
              )}
              <circle
                className={classes.dot}
                cx={getX(shownPoint.time)}
                cy={getY(shownPoint.value)}
                r={4}
              />
            </>
          )}
        </svg>
      )}
    </figure>
  );

  function handlePointer({ offsetX }: PointerEvent): void {
    onHover(start + ((offsetX - MARGIN.left) / plotWidth) * duration);
  }
};

function getNearest<Point extends { time: number }>(
  points: Point[],
  time: number,
): Point | undefined {
  let nearest = points.at(0);

  for (const point of points) {
    if (
      nearest &&
      Math.abs(point.time - time) < Math.abs(nearest.time - time)
    ) {
      nearest = point;
    }
  }
  return nearest;
}
