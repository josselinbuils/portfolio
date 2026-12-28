import { type TrendLine } from '../types';

/** A curve that is the closest one to some points. */
export type Trend = {
  /** Of the equation, from the constant. */
  coefficients: readonly number[];
  /** Share of the variations that it explains, known as R². */
  determination: number;
  getY: (x: number) => number;
};

export type TrendPoint = { x: number; y: number };

const EPSILON = 1e-12;

/** Undefined when the points do not allow this kind of curve, such as an exponential one with negative values. */
export function fitTrend(
  points: readonly TrendPoint[],
  { intercept, kind, order }: Pick<TrendLine, 'intercept' | 'kind' | 'order'>,
): Trend | undefined {
  const usesLogX = kind === 'logarithmic' || kind === 'power';
  const usesLogY = kind === 'exponential' || kind === 'power';
  const toX = usesLogX ? Math.log : (x: number) => x;
  const linePoints = points.map(({ x, y }) => ({
    x: toX(x),
    y: usesLogY ? Math.log(y) : y,
  }));

  if (!linePoints.every(({ x, y }) => Number.isFinite(x + y))) {
    return undefined;
  }
  const line = fitPolynomial(
    linePoints,
    kind === 'polynomial' ? order : 1,
    usesLogX || intercept === undefined
      ? undefined
      : usesLogY
        ? Math.log(intercept)
        : intercept,
  );

  if (!line || !usesLogY) {
    return line && { ...line, getY: (x) => line.getY(toX(x)) };
  }
  const [constant, ...others] = line.coefficients;

  return {
    coefficients: [Math.exp(constant), ...others],
    determination: line.determination,
    getY: (x) => Math.exp(line.getY(toX(x))),
  };
}

/** Mean of each point and of the ones before it. */
export function getMovingAverage(
  points: readonly TrendPoint[],
  period: number,
): TrendPoint[] {
  return points.slice(period - 1).map(({ x }, index) => ({
    x,
    y: getMean(points.slice(index, index + period).map(({ y }) => y)),
  }));
}

/** Coefficients of the powers of x from the ones of (x - center) / scale. */
function expand(
  factors: readonly number[],
  center: number,
  scale: number,
): number[] {
  return factors.reduceRight<number[]>((result, factor) => {
    const next = [...result.map((value) => (value * -center) / scale), 0];

    result.forEach((value, power) => {
      next[power + 1] += value / scale;
    });
    next[0] += factor;

    return next;
  }, []);
}

/** By least squares, around the middle of the points as their powers would be too large. */
function fitPolynomial(
  points: readonly TrendPoint[],
  order: number,
  intercept: number | undefined,
): Trend | undefined {
  const xs = points.map(({ x }) => x);
  const degree = Math.min(
    order,
    new Set(xs).size - (intercept === undefined ? 1 : 0),
  );

  if (degree < 1 || !Number.isFinite(intercept ?? 0)) {
    return undefined;
  }
  const center = intercept === undefined ? getMean(xs) : 0;
  const scale =
    xs.reduce((max, x) => Math.max(max, Math.abs(x - center)), 0) || 1;
  const base = intercept ?? 0;
  // The constant is known when there is an intercept
  const powers = Array.from({ length: degree + 1 }, (_, power) => power).slice(
    intercept === undefined ? 0 : 1,
  );
  const sum = (getItem: (u: number, y: number) => number): number =>
    points.reduce(
      (total, { x, y }) => total + getItem((x - center) / scale, y - base),
      0,
    );
  const solution = solve(
    powers.map((row) => [
      ...powers.map((column) => sum((u) => u ** (row + column))),
      sum((u, y) => y * u ** row),
    ]),
  );

  if (!solution) {
    return undefined;
  }
  const factors = intercept === undefined ? solution : [base, ...solution];
  const getY = (x: number): number =>
    factors.reduceRight(
      (total, factor) => total * ((x - center) / scale) + factor,
      0,
    );
  const mean =
    intercept === undefined ? getMean(points.map(({ y }) => y)) : base;
  const variation = points.reduce((total, { y }) => total + (y - mean) ** 2, 0);
  const error = points.reduce(
    (total, { x, y }) => total + (y - getY(x)) ** 2,
    0,
  );

  return {
    coefficients: expand(factors, center, scale),
    determination: variation === 0 ? 1 : 1 - error / variation,
    getY,
  };
}

function getMean(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Of linear equations whose last column is the result, by elimination. */
function solve(equations: number[][]): number[] | undefined {
  const size = equations.length;
  const rows = equations.map((row) => [...row]);

  for (let column = 0; column < size; column++) {
    const pivot = rows
      .slice(column)
      .reduce((best, row) =>
        Math.abs(row[column]) > Math.abs(best[column]) ? row : best,
      );

    if (Math.abs(pivot[column]) < EPSILON) {
      return undefined;
    }
    rows.splice(rows.indexOf(pivot), 1);
    rows.splice(column, 0, pivot);

    rows.forEach((row, index) => {
      if (index !== column) {
        const factor = row[column] / pivot[column];

        pivot.forEach((value, position) => {
          row[position] -= factor * value;
        });
      }
    });
  }
  return rows.map((row, index) => row[size] / row[index]);
}
