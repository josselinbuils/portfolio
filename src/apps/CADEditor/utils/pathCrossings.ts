import { type Point2 } from '../types/Feature';
import { type Arc } from './arc';
import {
  cutPath,
  getBounds,
  getClosestPoint,
  getPathDirection,
  getPathLength,
  getPathPoint,
  getPathRatio,
  isArc,
  type Path,
} from './paths';

/** Ratios of a common point on both paths. */
export type Crossing = [number, number];

const GAP_MAX = 1e-3;
const ITERATIONS_MAX = 20;
/** Part of the curves below which they cross only once, unless they touch. */
const PART_MIN = 1 / 64;
const SLOPE_MIN = 1e-9;
/** Paths that go less than this through each other only touch. */
const TOUCH_MAX = 1e-4;

/** Points that two paths have in common, except along the parts where they are the same. */
export function findCrossings(path: Path, other: Path): Crossing[] {
  if (!haveCommonBounds(path, other)) {
    return [];
  }
  if (isCurve(path) || isCurve(other)) {
    return findCurveCrossings(path, other);
  }
  const margins = [path, other].map((item) => GAP_MAX / getPathLength(item));

  return getCommonPoints(path, other)
    .map((point): Crossing => [
      getPathRatio(path, point),
      getPathRatio(other, point),
    ])
    .filter((ratios) =>
      ratios.every(
        (ratio, index) => ratio > -margins[index] && ratio < 1 + margins[index],
      ),
    )
    .map(([ratio, otherRatio]): Crossing => [clamp(ratio), clamp(otherRatio)]);
}

/** Points that two lines or circles have in common, as if they had no ends. */
export function getCommonPoints(
  path: Arc | Point2[],
  other: Arc | Point2[],
): Point2[] {
  if (!isArc(path)) {
    return isArc(other)
      ? getCommonPoints(other, path)
      : getIntersection(path, other);
  }
  const { center, radius } = path;
  /** Direction in which the common points are symmetrical. */
  let axis: Point2;
  /** Distance from the center to the line of the common points. */
  let distance: number;
  /** How far the circles are from only touching each other. */
  let depth: number;

  if (isArc(other)) {
    const dx = other.center[0] - center[0];
    const dy = other.center[1] - center[1];
    const gap = Math.hypot(dx, dy);

    if (gap < TOUCH_MAX) {
      return [];
    }
    axis = [dx / gap, dy / gap];
    distance = (gap ** 2 + radius ** 2 - other.radius ** 2) / (2 * gap);
    depth = Math.min(
      radius + other.radius - gap,
      gap - Math.abs(radius - other.radius),
    );
    // The point where they touch is on the line of the centers
    distance = depth < TOUCH_MAX ? Math.sign(distance) * radius : distance;
  } else {
    const [start, end] = other;
    const [dx, dy] = [end[0] - start[0], end[1] - start[1]];
    const length = Math.hypot(dx, dy) || 1;
    axis = [-dy / length, dx / length];
    distance =
      (start[0] - center[0]) * axis[0] + (start[1] - center[1]) * axis[1];
    depth = radius - Math.abs(distance);
  }
  if (depth < -TOUCH_MAX) {
    return [];
  }
  const half = Math.sqrt(Math.max(radius ** 2 - distance ** 2, 0));

  return (depth < TOUCH_MAX ? [0] : [-half, half]).map((offset) => [
    center[0] + distance * axis[0] - offset * axis[1],
    center[1] + distance * axis[1] + offset * axis[0],
  ]);
}

/** Closest common point of two paths, undefined when they have none. */
function approach(
  path: Path,
  other: Path,
  [initialRatio, initialOtherRatio]: Crossing,
): Crossing | undefined {
  let ratio = initialRatio;
  let otherRatio = initialOtherRatio;
  let gap = Infinity;

  for (let iteration = 0; iteration < ITERATIONS_MAX; iteration++) {
    const point = getPathPoint(path, ratio);
    const otherPoint = getPathPoint(other, otherRatio);
    const [x, y] = [otherPoint[0] - point[0], otherPoint[1] - point[1]];
    const direction = getPathDirection(path, ratio);
    const otherDirection = getPathDirection(other, otherRatio);
    const divisor = cross(direction, otherDirection);
    gap = Math.hypot(x, y);

    if (
      gap < SLOPE_MIN ||
      Math.abs(divisor) <
        SLOPE_MIN * Math.hypot(...direction) * Math.hypot(...otherDirection)
    ) {
      break;
    }
    ratio = clamp(ratio + cross([x, y], otherDirection) / divisor);
    otherRatio = clamp(otherRatio + cross([x, y], direction) / divisor);
  }
  return gap < TOUCH_MAX ? [ratio, otherRatio] : undefined;
}

function clamp(ratio: number): number {
  return Math.min(Math.max(ratio, 0), 1);
}

function cross(a: Point2, b: Point2): number {
  return a[0] * b[1] - a[1] * b[0];
}

/** Looks for them in smaller and smaller parts, then moves along both paths up to the common point. */
function findCurveCrossings(path: Path, other: Path): Crossing[] {
  if (isSamePath(path, other)) {
    return [];
  }
  const crossings: Crossing[] = [];
  const parts = [{ from: [0, 0], paths: [path, other], size: [1, 1] }];

  while (parts.length > 0) {
    const { from, paths, size } = parts.pop()!;

    if (!haveCommonBounds(paths[0], paths[1])) {
      continue;
    }
    if (size[0] <= PART_MIN && (size[1] <= PART_MIN || !isBent(paths[1]))) {
      const crossing = approach(path, other, [
        from[0] + size[0] / 2,
        size[1] <= PART_MIN
          ? from[1] + size[1] / 2
          : clamp(getPathRatio(other, getPathPoint(paths[0], 0.5))),
      ]);
      if (crossing) {
        crossings.push(crossing);
      }
      continue;
    }
    // Only a curve or an arc has to be divided
    const index = size[0] >= size[1] || !isBent(paths[1]) ? 0 : 1;

    for (const start of [0, 0.5]) {
      parts.push({
        from: from.with(index, from[index] + start * size[index]),
        paths: paths.with(index, cutPath(paths[index], start, start + 0.5)),
        size: size.with(index, size[index] / 2),
      });
    }
  }
  return crossings
    .sort(([a], [b]) => a - b)
    .reduce<Crossing[]>((kept, crossing) => {
      const last = kept.at(-1);
      // They have not left each other since the previous one
      const isSame =
        last !== undefined &&
        [0.25, 0.5, 0.75].every((position) => {
          const point = getPathPoint(
            path,
            last[0] + position * (crossing[0] - last[0]),
          );
          return getGap(point, getClosestPoint(other, point)) < TOUCH_MAX;
        });
      return isSame ? kept : [...kept, crossing];
    }, []);
}

function getGap(a: Point2, b: Point2): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function getIntersection(
  [start, end]: Point2[],
  [otherStart, otherEnd]: Point2[],
): Point2[] {
  const direction: Point2 = [end[0] - start[0], end[1] - start[1]];
  const otherDirection: Point2 = [
    otherEnd[0] - otherStart[0],
    otherEnd[1] - otherStart[1],
  ];
  const divisor = cross(direction, otherDirection);

  if (
    Math.abs(divisor) <=
    SLOPE_MIN * Math.hypot(...direction) * Math.hypot(...otherDirection)
  ) {
    return [];
  }
  const ratio =
    cross(
      [otherStart[0] - start[0], otherStart[1] - start[1]],
      otherDirection,
    ) / divisor;

  return [[start[0] + ratio * direction[0], start[1] + ratio * direction[1]]];
}

function haveCommonBounds(path: Path, other: Path): boolean {
  const [left, bottom, right, top] = getBounds(path);
  const [otherLeft, otherBottom, otherRight, otherTop] = getBounds(other);

  return (
    left < otherRight + GAP_MAX &&
    otherLeft < right + GAP_MAX &&
    bottom < otherTop + GAP_MAX &&
    otherBottom < top + GAP_MAX
  );
}

function isBent(path: Path): boolean {
  return isArc(path) || isCurve(path);
}

function isCurve(path: Path): boolean {
  return !isArc(path) && path.length > 2;
}

/** The same curve twice, possibly in the other direction. */
function isSamePath(path: Path, other: Path): boolean {
  return (
    !isArc(path) &&
    !isArc(other) &&
    path.length === other.length &&
    [other, other.toReversed()].some((points) =>
      points.every((point, index) => getGap(point, path[index]) < GAP_MAX),
    )
  );
}
