import { type Metric } from '../interfaces';

const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

const HOUR_FORMAT = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
});
const SHORT_DAY_FORMAT = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  weekday: 'short',
});
const TIME_FORMAT = new Intl.DateTimeFormat('en-GB', { timeStyle: 'medium' });

/** From a number of hours since midnight. */
export function formatClockHour(hours: number): string {
  const minutes = Math.round(hours * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** 1 h 05 min, 12 min or 45 s. */
export function formatDuration(durationMs: number): string {
  if (durationMs < MINUTE_MS) {
    return `${Math.max(Math.round(durationMs / 1000), 0)} s`;
  }
  const minutes = Math.round(durationMs / MINUTE_MS);

  return durationMs < HOUR_MS
    ? `${minutes} min`
    : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
}

/** From the units of the charger to the ones that are easy to read. */
export function formatMetric(metric: Metric, value: number): string {
  switch (metric) {
    case 'current':
      return `${value.toFixed(1)} A`;
    case 'energy':
      return `${(value / 1000).toFixed(2)} kWh`;
    case 'power':
      return `${(value / 1000).toFixed(2)} kW`;
    case 'voltage':
      return `${value.toFixed(0)} V`;
  }
}

/** With the day when it is not today. */
export function formatMoment(time: number, now: number): string {
  return new Date(time).toDateString() === new Date(now).toDateString()
    ? formatHour(time)
    : `${formatShortDay(time)}, ${formatHour(time)}`;
}

/** So that a line never ends between a number and its unit or its month. */
export function keepTogether(text: string): string {
  return text.replaceAll(
    /(?<=\d) (?=(?:[A-Z][a-z]{2}|A|h|kWh?|min|s|V)\b)|(?<=\d h) (?=\d)/g,
    '\u00A0',
  );
}

/** To go on with a sentence. */
export function toLowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

export const formatHour = (time: number) => HOUR_FORMAT.format(time);
export const formatShortDay = (time: number) => SHORT_DAY_FORMAT.format(time);
export const formatTime = (time: number) => TIME_FORMAT.format(time);
