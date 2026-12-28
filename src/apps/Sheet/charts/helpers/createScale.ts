/** Places values between the start of an axis, 0, and its end, 1. */
export type Scale = {
  getRatio: (value: number) => number;
  max: number;
  min: number;
  /** Values that have a label. */
  ticks: readonly number[];
};

export type ScaleOptions = {
  hasZero: boolean;
  isReversed: boolean;
  logBase?: number;
  /** Added at both ends, as a share of the values. */
  margin?: number;
  max?: number;
  min?: number;
  step?: number;
  /** The most labels that there is room for. */
  tickCount: number;
};

const LOG_MARGIN = 1e-9;
/** Under this share of the highest value, the difference would not be seen from zero. */
const SMALL_VARIATION = 1 / 6;
const TICK_COUNT_MAX = 100;

/** Axis with rounded steps around some values, as Excel does. */
export function createScale(
  values: Iterable<number>,
  {
    hasZero,
    isReversed,
    logBase,
    margin = 0.05,
    tickCount,
    ...fixed
  }: ScaleOptions,
): Scale {
  let low = Infinity;
  let high = -Infinity;

  for (const value of values) {
    if (Number.isFinite(value) && (!logBase || value > 0)) {
      low = Math.min(low, value);
      high = Math.max(high, value);
    }
  }
  if (low > high) {
    [low, high] = logBase ? [1, logBase] : [0, 1];
  }
  const place = isReversed
    ? (ratio: number) => 1 - ratio
    : (ratio: number) => ratio;

  if (logBase) {
    const getPower = (value: number) => Math.log(value) / Math.log(logBase);
    const first = Math.floor(getPower(fixed.min || low) + LOG_MARGIN);
    const last = Math.max(
      Math.ceil(getPower(fixed.max || high) - LOG_MARGIN),
      first + 1,
    );
    const step = Math.ceil((last - first) / tickCount);

    return {
      getRatio: (value) =>
        place(value > 0 ? (getPower(value) - first) / (last - first) : 0),
      max: logBase ** last,
      min: logBase ** first,
      ticks: Array.from(
        { length: Math.floor((last - first) / step) + 1 },
        (_, index) => logBase ** (first + index * step),
      ),
    };
  }
  const isFarFromZero =
    !hasZero &&
    low < high &&
    low * high > 0 &&
    high - low < SMALL_VARIATION * Math.max(Math.abs(low), Math.abs(high));
  const getMargin = (isTowardsZero: boolean): number =>
    (high - low) * (isFarFromZero && isTowardsZero ? 0.5 : margin);

  if (!isFarFromZero) {
    low = Math.min(low, 0);
    high = Math.max(high, 0);
  }
  if (low === high) {
    high = low + 1;
  }
  const start = fixed.min ?? (low === 0 ? 0 : low - getMargin(low > 0));
  const end = fixed.max ?? (high === 0 ? 0 : high + getMargin(high < 0));
  const range = end > start ? end - start : 1;
  const step =
    fixed.step && range / fixed.step <= TICK_COUNT_MAX
      ? fixed.step
      : getRoundStep(range / tickCount);
  const min = fixed.min ?? round(Math.floor(start / step) * step);
  const max = Math.max(
    fixed.max ?? round(Math.ceil(end / step) * step),
    fixed.max === undefined ? min + step : min,
  );
  const size = max > min ? max - min : 1;

  return {
    getRatio: (value) => place((value - min) / size),
    max: min + size,
    min,
    ticks: Array.from(
      { length: Math.floor(round(size / step)) + 1 },
      (_, index) => round(min + index * step),
    ),
  };
}

/** The next one among 1, 2, 5, 10, 20... */
function getRoundStep(step: number): number {
  const power = 10 ** Math.floor(Math.log10(step));
  const digit = [1, 2, 5].find((item) => item * power >= step * 0.999) ?? 10;

  return round(digit * power);
}

/** Without the errors of the calculations with decimals. */
function round(value: number): number {
  return Number(value.toPrecision(12));
}
