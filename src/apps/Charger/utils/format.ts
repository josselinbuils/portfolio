import { type Metric } from '../interfaces';

const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

const DAY_FORMAT = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  weekday: 'long',
});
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

export const formatDay = (time: number) => DAY_FORMAT.format(time);
export const formatHour = (time: number) => HOUR_FORMAT.format(time);
export const formatShortDay = (time: number) => SHORT_DAY_FORMAT.format(time);
export const formatTime = (time: number) => TIME_FORMAT.format(time);
