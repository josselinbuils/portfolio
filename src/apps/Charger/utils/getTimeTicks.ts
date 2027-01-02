const MINUTE_MS = 60 * 1000;
const STEPS_MIN = [1, 2, 5, 10, 15, 30, 60, 120, 180, 360, 720];

/** Round times of the clock, as many as there can be up to a count. */
export function getTimeTicks(
  start: number,
  end: number,
  maxCount: number,
): number[] {
  const midnight = new Date(start).setHours(0, 0, 0, 0);
  const getTicks = (stepMin: number) => {
    const step = stepMin * MINUTE_MS;
    const first = midnight + Math.ceil((start - midnight) / step) * step;
    return Array.from(
      { length: Math.max(Math.floor((end - first) / step) + 1, 0) },
      (_, index) => first + index * step,
    );
  };
  const step =
    STEPS_MIN.find(
      (stepMin) => (end - start) / (stepMin * MINUTE_MS) <= maxCount,
    ) ?? 1440;

  return getTicks(step);
}
