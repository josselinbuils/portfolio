import { type Point2 } from '../types/Feature';

/** Control points of a cubic Bézier curve, between its two ends. */
export type Controls = [Point2, Point2];

const ERROR_MAX = 1e-12;
const ITERATIONS_MAX = 100;
/** A closed curve that goes back on itself has no inside. */
const CLOSED_COUNT_MIN = 3;

export function canClose(points: Point2[]): boolean {
  return points.length >= CLOSED_COUNT_MIN;
}

/**
 * Smooth curve through some points: one cubic Bézier curve from each point to
 * the next one, whose direction and curvature are continuous. The page and the
 * kernel both draw it from here.
 */
export function getSplineControls(
  points: Point2[],
  isClosed = false,
): Controls[] {
  const count = points.length;
  const spans = points
    .slice(0, isClosed ? count : count - 1)
    .map((start, index) => {
      const end = points[(index + 1) % count];
      // The curve is travelled at a constant speed, more or less
      const length =
        Math.hypot(end[0] - start[0], end[1] - start[1]) || Number.EPSILON;

      return {
        end,
        length,
        slope: start.map((value, axis) => (end[axis] - value) / length),
        start,
      };
    });
  const slopes = points.map((_, index) => {
    const before = spans.at(index - 1)!;
    const after = spans.at(index) ?? before;

    if (!isClosed && (index === 0 || index === count - 1)) {
      // The one of the parabola that goes through the three closest points
      const [close, far] =
        index === 0 ? [spans[0], spans.at(1)] : [before, spans.at(index - 2)];
      const next = count > 2 ? far! : close;

      return close.slope.map(
        (value, axis) =>
          value +
          ((value - next.slope[axis]) * close.length) /
            (close.length + next.length),
      );
    }
    return after.slope.map((value, axis) => (value + before.slope[axis]) / 2);
  });

  // Each step makes the curvature continuous at a point, which moves the others less and less
  for (let error = 1, iteration = 0; iteration < ITERATIONS_MAX; iteration++) {
    if (error < ERROR_MAX) {
      break;
    }
    error = 0;

    for (
      let index = isClosed ? 0 : 1;
      index < (isClosed ? count : count - 1);
      index++
    ) {
      const before = spans.at(index - 1)!;
      const after = spans[index];
      const previous = slopes.at(index - 1)!;
      const next = slopes[(index + 1) % count];
      const slope = slopes[index].map(
        (_, axis) =>
          (3 *
            (after.length * before.slope[axis] +
              before.length * after.slope[axis]) -
            after.length * previous[axis] -
            before.length * next[axis]) /
          (2 * (before.length + after.length)),
      );
      error = Math.max(
        error,
        ...slope.map((value, axis) => Math.abs(value - slopes[index][axis])),
      );
      slopes[index] = slope;
    }
  }

  return spans.map(({ end, length, start }, index) => {
    const slope = slopes[index];
    const endSlope = slopes[(index + 1) % count];

    return [
      [start[0] + (slope[0] * length) / 3, start[1] + (slope[1] * length) / 3],
      [
        end[0] - (endSlope[0] * length) / 3,
        end[1] - (endSlope[1] * length) / 3,
      ],
    ];
  });
}
