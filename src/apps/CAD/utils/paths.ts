import { type Point2 } from '../types/Feature';
import { type Arc, getArcPoint, getArcRatio } from './arc';

/** Of a box around a path: left, bottom, right and top. */
export type Bounds = [number, number, number, number];

/** The points are the ends of a line, or the four ones of a cubic Bézier curve. */
export type Path = Arc | Point2[];

const CLOSEST_ITERATIONS = 12;
const CURVE_SEGMENTS = 32;
const HEIGHT_OFFSET = 1.2345e-7;
const TURN = 2 * Math.PI;

const pointsByPath = new WeakMap<Point2[], Point2[]>();

/** Part of a path between two ratios, reversed when the second one is the smallest. */
export function cutPath(path: Path, from: number, to: number): Path {
  if (isArc(path)) {
    return {
      ...path,
      start: path.start + from * path.sweep,
      sweep: (to - from) * path.sweep,
    };
  }
  return path.length === 2
    ? [getPathPoint(path, from), getPathPoint(path, to)]
    : [
        [from, from, from],
        [from, from, to],
        [from, to, to],
        [to, to, to],
      ].map((ratios) => getBlend(path, ratios));
}

export function getBounds(path: Path): Bounds {
  let points = path as Point2[];

  if (isArc(path)) {
    const { center, radius, start, sweep } = path;
    const [first, last] = [start, start + sweep].sort((a, b) => a - b);
    const quarter = TURN / 4;
    points = [getArcPoint(path, 0), getArcPoint(path, 1)];

    for (
      let index = Math.ceil(first / quarter);
      index <= last / quarter;
      index++
    ) {
      points.push([
        center[0] + radius * Math.cos(index * quarter),
        center[1] + radius * Math.sin(index * quarter),
      ]);
    }
  }
  return points.reduce<Bounds>(
    ([left, bottom, right, top], [x, y]) => [
      Math.min(left, x),
      Math.min(bottom, y),
      Math.max(right, x),
      Math.max(top, y),
    ],
    [Infinity, Infinity, -Infinity, -Infinity],
  );
}

/** Area between a path and the line of its ends, positive when it is on the right of the line. */
export function getBulge(path: Path): number {
  if (isArc(path)) {
    return (path.radius ** 2 * (path.sweep - Math.sin(path.sweep))) / 2;
  }
  if (path.length === 2) {
    return 0;
  }
  const [origin] = path;
  // Exact up to the fifth degree
  const offset = Math.sqrt(0.6) / 2;

  return [
    [0.5 - offset, 5 / 18],
    [0.5, 8 / 18],
    [0.5 + offset, 5 / 18],
  ].reduce((sum, [ratio, weight]) => {
    const [x, y] = getPathPoint(path, ratio);
    const [dx, dy] = getPathDirection(path, ratio);

    return sum + (weight * ((x - origin[0]) * dy - (y - origin[1]) * dx)) / 2;
  }, 0);
}

/** Closest point of a path, which can be one of its ends. */
export function getClosestPoint(path: Path, point: Point2): Point2 {
  return getPathPoint(
    path,
    Math.min(Math.max(getPathRatio(path, point), 0), 1),
  );
}

/** Derivative by the ratio. */
export function getPathDirection(path: Path, ratio: number): Point2 {
  if (isArc(path)) {
    const angle = path.start + ratio * path.sweep;
    const speed = path.radius * path.sweep;

    return [-speed * Math.sin(angle), speed * Math.cos(angle)];
  }
  if (path.length === 2) {
    return [path[1][0] - path[0][0], path[1][1] - path[0][1]];
  }
  const [start, end] = [0, 1].map((side) =>
    getBlend(path.slice(side, side + 3), [ratio, ratio]),
  );
  return [3 * (end[0] - start[0]), 3 * (end[1] - start[1])];
}

export function getPathLength(path: Path): number {
  if (isArc(path)) {
    return path.radius * Math.abs(path.sweep);
  }
  const points = getPathPoints(path);

  return points.reduce(
    (sum, [x, y], index) =>
      index > 0
        ? sum + Math.hypot(x - points[index - 1][0], y - points[index - 1][1])
        : 0,
    0,
  );
}

/** The ratio goes from 0 at its first point to 1 at the last one. */
export function getPathPoint(path: Path, ratio: number): Point2 {
  return isArc(path)
    ? getArcPoint(path, ratio)
    : getBlend(path, Array<number>(path.length - 1).fill(ratio));
}

/** Points of the straight lines that a line or a Bézier curve is drawn with, both ends included. */
export function getPathPoints(path: Point2[]): Point2[] {
  if (path.length === 2) {
    return path;
  }
  const points =
    pointsByPath.get(path) ??
    Array.from({ length: CURVE_SEGMENTS + 1 }, (_, index) =>
      getPathPoint(path, index / CURVE_SEGMENTS),
    );
  pointsByPath.set(path, points);

  return points;
}

/**
 * Ratio of the closest point of a path. A line or an arc also goes on beyond its
 * ends: it is negative before the start, and above 1 after the end.
 */
export function getPathRatio(path: Path, point: Point2): number {
  if (isArc(path)) {
    const ratio = getArcRatio(path, point);
    const turn = TURN / Math.abs(path.sweep);

    return ratio > (1 + turn) / 2 ? ratio - turn : ratio;
  }
  if (path.length === 2) {
    const [start, end] = path;
    const [dx, dy] = [end[0] - start[0], end[1] - start[1]];

    return (
      ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy) /
      (dx * dx + dy * dy || 1)
    );
  }
  const getGap = (ratio: number) => {
    const [x, y] = getPathPoint(path, ratio);
    return Math.hypot(x - point[0], y - point[1]);
  };
  const distances = getPathPoints(path).map(([x, y]) =>
    Math.hypot(x - point[0], y - point[1]),
  );
  let ratio = distances.indexOf(Math.min(...distances)) / CURVE_SEGMENTS;
  let step = 1 / CURVE_SEGMENTS;

  // Goes along the curve, then more and more slowly
  for (let iteration = 0; iteration < 4 * CLOSEST_ITERATIONS; iteration++) {
    const position = getPathPoint(path, ratio);
    const [dx, dy] = getPathDirection(path, ratio);
    const move =
      ((point[0] - position[0]) * dx + (point[1] - position[1]) * dy) /
      (dx * dx + dy * dy || 1);
    const next = Math.min(
      Math.max(ratio + Math.min(Math.max(move, -step), step), 0),
      1,
    );

    if (Math.abs(next - ratio) < 1e-14) {
      break;
    }
    if (getGap(next) < getGap(ratio)) {
      ratio = next;
    } else {
      step /= 4;
    }
  }
  return ratio;
}

export function isArc(path: Path): path is Arc {
  return !Array.isArray(path);
}

/** Even-odd rule, for the sides of a closed shape. */
export function isInsidePaths([x, exactY]: Point2, paths: Path[]): boolean {
  // Not exactly as high as the ends of the paths, which are not the same up to the last digit
  const y = exactY + HEIGHT_OFFSET;

  return paths.reduce((isInside, path) => {
    if (!isArc(path)) {
      // A curve stays between its control points
      const isAside =
        path.every((point) => point[1] > y) ||
        path.every((point) => point[1] <= y) ||
        path.every((point) => point[0] <= x);

      return isInside !== (!isAside && doesCross(getPathPoints(path), [x, y]));
    }
    const { center, radius, sweep } = path;
    const isInCircle = Math.hypot(x - center[0], y - center[1]) < radius;

    if (Math.abs(sweep) > TURN - 1e-9) {
      return isInside !== isInCircle;
    }
    // Between the arc and the line of its ends
    const [start, end] = [getArcPoint(path, 0), getArcPoint(path, 1)];
    const side =
      (end[0] - start[0]) * (y - start[1]) -
      (end[1] - start[1]) * (x - start[0]);

    return (
      isInside !==
      ((isInCircle && side * sweep < 0) !== doesCross([start, end], [x, y]))
    );
  }, false);
}

/** Whether a box is in another one. */
export function isWithin(
  [left, bottom, right, top]: Bounds,
  other: Bounds,
  margin = 0,
): boolean {
  return (
    left >= other[0] - margin &&
    bottom >= other[1] - margin &&
    right <= other[2] + margin &&
    top <= other[3] + margin
  );
}

/** Whether a polyline crosses an odd number of times the horizontal line on the right of a point. */
function doesCross(points: Point2[], [x, y]: Point2): boolean {
  return points.slice(1).reduce((isCrossed, [bx, by], index) => {
    const [ax, ay] = points[index];

    return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax
      ? !isCrossed
      : isCrossed;
  }, false);
}

/** Point of a curve given by its control points, or control point of a part of it when the ratios differ. */
function getBlend(points: Point2[], ratios: number[]): Point2 {
  return ratios.reduce<Point2[]>(
    (result, ratio) =>
      result
        .slice(1)
        .map((end, index): Point2 => [
          (1 - ratio) * result[index][0] + ratio * end[0],
          (1 - ratio) * result[index][1] + ratio * end[1],
        ]),
    points,
  )[0];
}
