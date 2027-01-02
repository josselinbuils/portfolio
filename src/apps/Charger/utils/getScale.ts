const TICK_COUNT = 3;

/** Bounds and ticks with round values. Starts from 0, except for what always stays far from it. */
export function getScale(
  values: number[],
  startsFromZero: boolean,
): { max: number; min: number; ticks: number[] } {
  const highest = Math.max(...values);
  const lowest = startsFromZero ? 0 : Math.min(...values);
  const range = highest - lowest || Math.abs(highest) * 0.1 || 1;
  const magnitude = 10 ** Math.floor(Math.log10(range / TICK_COUNT));
  const step =
    [1, 2, 5, 10]
      .map((factor) => factor * magnitude)
      .find((size) => range / size <= TICK_COUNT) ?? range;
  const min = Math.floor(lowest / step) * step;
  const max = Math.max(Math.ceil(highest / step) * step, min + step);
  const count = Math.round((max - min) / step);

  return {
    max,
    min,
    ticks: Array.from({ length: count + 1 }, (_, index) => min + index * step),
  };
}
