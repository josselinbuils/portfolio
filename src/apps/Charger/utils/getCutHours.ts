import { getClockHour } from './getPeriods';

/** Cuts further apart than this do not share an hour. */
const SPAN_MAX_HOURS = 2;
const STEP_HOURS = 1 / 6;

/**
 * Hours of the clock between which all the cuts happened, rounded to 10 minutes, if they are close enough to mean
 * something. The end comes before the start when midnight is between them.
 */
export function getCutHours(
  times: number[],
): undefined | { endHour: number; startHour: number } {
  if (times.length < 2) {
    return;
  }
  const hours = times.map(getClockHour).sort((a, b) => a - b);
  // All of them are between the two sides of the longest time without any
  const spans = hours.map((startHour, index) => {
    const endHour = hours[(index + hours.length - 1) % hours.length];
    return { endHour, length: (endHour - startHour + 24) % 24, startHour };
  });
  const { endHour, length, startHour } = spans.reduce((best, span) =>
    span.length < best.length ? span : best,
  );

  return length > SPAN_MAX_HOURS
    ? undefined
    : {
        endHour: ((Math.floor(endHour / STEP_HOURS) + 1) * STEP_HOURS) % 24,
        startHour: Math.floor(startHour / STEP_HOURS) * STEP_HOURS,
      };
}
