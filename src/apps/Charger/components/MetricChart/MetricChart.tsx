import { type FunctionComponent } from 'preact';
import { useRef } from 'preact/hooks';

import { useElementSize } from '@/platform/hooks/useElementSize';

import { type Metric, type Reading } from '../../interfaces';
import { formatHour, formatMetric, formatTime } from '../../utils/format';
import { getScale } from '../../utils/getScale';
import classes from './MetricChart.module.css';

/** Without readings for longer, the line stops rather than making them up. */
const GAP_MIN_MS = 5 * 60 * 1000;
const HEIGHT_PX = 132;
const MARGIN = { bottom: 22, left: 44, right: 10, top: 8 };
const TIME_TICK_GAP_PX = 110;

export type MetricChartProps = {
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
  const { max, min, ticks } = getScale(
    points.map(({ value }) => value),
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

  const shownPoint =
    hoveredTime === undefined ? points.at(-1) : getNearest(points, hoveredTime);
  const timeTickCount = Math.max(Math.floor(plotWidth / TIME_TICK_GAP_PX), 1);

  return (
    <figure className={classes.chart} ref={ref}>
      <figcaption>
        {label}
        {shownPoint && (
          <span>
            <strong>{formatMetric(metric, shownPoint.value)}</strong> at{' '}
            {formatTime(shownPoint.time)}
          </span>
        )}
      </figcaption>
      {width > 0 && (
        <svg
          aria-label={`${label} during the charge. The readings of the list have each value.`}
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
          {Array.from({ length: timeTickCount + 1 }, (_, index) => {
            const time = start + (duration * index) / timeTickCount;
            return (
              <text
                key={time}
                text-anchor={
                  index === 0
                    ? 'start'
                    : index === timeTickCount
                      ? 'end'
                      : 'middle'
                }
                x={getX(time)}
                y={HEIGHT_PX - 4}
              >
                {formatHour(time)}
              </text>
            );
          })}
          <path className={classes.line} d={line} />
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
