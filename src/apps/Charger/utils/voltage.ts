import { type Charge, type Metric } from '../interfaces';
import { formatDuration, formatMetric } from './format';

/** The grid must stay within 10 % of 230 V. */
export const MAX_VOLTAGE = 253;
export const MIN_VOLTAGE = 207;
const FALL_MIN_V = 8;
/** An older reading tells nothing about the moment that matters. */
const READING_MAX_AGE_MS = 5 * 60 * 1000;
/** How much the voltage moves without anything happening. */
const USUAL_RANGE_V = 3;

/** What the voltage did before the power stopped. */
export function describeVoltage(
  charge: Charge,
  time: number | undefined,
): string | undefined {
  const last = getLastReading(charge, 'voltage', time);

  if (!last) {
    return;
  }
  const points = charge.readings.flatMap((reading) =>
    reading.voltage === undefined || reading.time > last.time
      ? []
      : [{ time: reading.time, value: reading.voltage }],
  );
  const values = points.map(({ value }) => value).sort((a, b) => a - b);
  const usual = values[Math.floor(values.length / 2)];
  const value = formatMetric('voltage', last.value);

  if (usual - last.value >= FALL_MIN_V) {
    const fallStart =
      points.findLast((point) => point.value >= usual - USUAL_RANGE_V)?.time ??
      last.time;
    return `The voltage fell from ${formatMetric('voltage', usual)} to ${value} in ${formatDuration(last.time - fallStart)}.`;
  }
  return getVoltageProblem(last.value)
    ? `The voltage was at ${value} just before.`
    : `The voltage was normal just before, at ${value}.`;
}

/** The one of a moment, by default the last one. */
export function getLastReading(
  { readings }: Charge,
  metric: Metric,
  time = Infinity,
): undefined | { time: number; value: number } {
  const reading = readings.findLast(
    (other) => other[metric] !== undefined && other.time <= time,
  );
  const value = reading?.[metric];

  return reading === undefined ||
    value === undefined ||
    (time !== Infinity && time - reading.time > READING_MAX_AGE_MS)
    ? undefined
    : { time: reading.time, value };
}

/** From what shows, without the decimals. */
export function getVoltageProblem(
  voltage: number,
): 'too high' | 'too low' | undefined {
  const value = Math.round(voltage);
  return value < MIN_VOLTAGE
    ? 'too low'
    : value > MAX_VOLTAGE
      ? 'too high'
      : undefined;
}
