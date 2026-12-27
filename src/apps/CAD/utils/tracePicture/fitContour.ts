import { type PictureOutline, type Point2 } from '../../types/Feature';
import { getPathPoint } from '../paths';
import { getDistance } from '../sketchEntities';
import { getSplineControls } from '../spline';

/** The lengths are in pixels. */
const CORNER_ANGLE = (35 * Math.PI) / 180;
/** A corner is slightly round once traced: its sides are straight from there. */
const CORNER_REACH = 2.5;
/** On each side of a point, to know whether it is a corner. */
const CORNER_SPAN = 5;
/** How far the corner can be from its round version. */
const CORNER_SHIFT_MAX = 4;
const ERROR_MAX = 0.5;
/** Of a smooth outline, before others are added. */
const KNOTS_MIN = 4;
const SEGMENTS = 8;
const SPAN_MIN = 2;

type ClosedLine = ReturnType<typeof createClosedLine>;

/** Place along a contour, from its first point. */
type Position = number;

/** Lines and smooth curves that follow a contour, with as few points as possible. */
export function fitContour(contour: Point2[]): PictureOutline {
  const line = createClosedLine(contour);
  const corners = findCorners(line);

  if (corners.length === 0) {
    const knots = Array.from(
      { length: KNOTS_MIN },
      (_, index) => (index * line.length) / KNOTS_MIN,
    );
    return {
      corners: [],
      points: fitCurve(line, [...knots, line.length], true).slice(0, -1),
    };
  }
  const points: Point2[] = [];
  const cornerIndexes = corners.map(({ point, position }, index) => {
    const next = corners.at(index + 1) ?? corners[0];
    const end =
      next.position > position ? next.position : next.position + line.length;
    const start = points.length;

    points.push(
      ...fitCurve(line, [position, end], false, [point, next.point]).slice(
        0,
        -1,
      ),
    );
    return start;
  });

  return { corners: cornerIndexes, points };
}

function createClosedLine(points: Point2[]) {
  const positions: Position[] = [0];

  points.forEach((point, index) => {
    positions.push(
      positions[index] +
        getDistance(point, points[(index + 1) % points.length]),
    );
  });
  const length = positions.at(-1)!;

  function getPoint(position: Position): Point2 {
    const place = ((position % length) + length) % length;
    let [first, last] = [0, points.length];

    while (last - first > 1) {
      const middle = (first + last) >> 1;

      if (positions[middle] <= place) {
        first = middle;
      } else {
        last = middle;
      }
    }
    const [x, y] = points[first];
    const [nextX, nextY] = points[(first + 1) % points.length];
    const ratio =
      (place - positions[first]) /
      (positions[first + 1] - positions[first] || 1);

    return [x + ratio * (nextX - x), y + ratio * (nextY - y)];
  }

  return {
    getPoint,
    /** Without the noise of the pixels. */
    getSmoothPoint: (position: Position): Point2 => {
      const [before, point, after] = [-1.5, 0, 1.5].map((offset) =>
        getPoint(position + offset),
      );
      return [0, 1].map(
        (axis) => (before[axis] + 2 * point[axis] + after[axis]) / 4,
      ) as Point2;
    },
    length,
    points,
    positions: positions.slice(0, -1),
  };
}

function findCorners({
  getPoint,
  length,
  points,
  positions,
}: ClosedLine): { point: Point2; position: Position }[] {
  if (length < 4 * CORNER_SPAN) {
    return [];
  }
  const turns = points.map((point, index) =>
    Math.abs(
      getTurn(
        getPoint(positions[index] - CORNER_SPAN),
        point,
        getPoint(positions[index] + CORNER_SPAN),
      ),
    ),
  );
  const getGap = (a: Position, b: Position) => {
    const gap = Math.abs(a - b);
    return Math.min(gap, length - gap);
  };
  const kept: number[] = [];

  // The sharpest ones first
  turns
    .map((_, index) => index)
    .filter((index) => turns[index] > CORNER_ANGLE)
    .sort((a, b) => turns[b] - turns[a])
    .forEach((index) => {
      if (
        kept.every(
          (other) => getGap(positions[index], positions[other]) > CORNER_SPAN,
        )
      ) {
        kept.push(index);
      }
    });

  return kept
    .sort((a, b) => a - b)
    .map((index) => {
      const position = positions[index];
      const [before, after] = [-1, 1].map((side) =>
        [2 * CORNER_REACH, CORNER_REACH].map((offset) =>
          getPoint(position + side * offset),
        ),
      );
      const point = getIntersection(before, after);

      return {
        point:
          point && getDistance(point, points[index]) < CORNER_SHIFT_MAX
            ? point
            : points[index],
        position,
      };
    });
}

/** Points of a line or of a smooth curve that stays close to a part of a contour. */
function fitCurve(
  line: ClosedLine,
  [start, ...otherKnots]: Position[],
  isClosed: boolean,
  ends?: [Point2, Point2],
): Point2[] {
  let knots = [start, ...otherKnots];
  const end = knots.at(-1)!;
  const margin = isClosed ? 0 : CORNER_REACH;
  const samples = Array.from(
    { length: Math.max(Math.floor(end - start), 1) },
    (_, index) => start + index + 0.5,
  )
    .filter((position) => position > start + margin && position < end - margin)
    .map((position) => ({ point: line.getSmoothPoint(position), position }));
  const getPoints = (positions: Position[]) =>
    positions.map((position, index) => {
      if (ends && index === 0) {
        return ends[0];
      }
      return ends && index === positions.length - 1
        ? ends[1]
        : line.getSmoothPoint(position);
    });

  /** Of each part between two knots. */
  function getErrors(positions: Position[]): number[] {
    const points = getPoints(positions);
    const controls =
      positions.length > 2
        ? getSplineControls(isClosed ? points.slice(0, -1) : points, isClosed)
        : [];
    const errors = Array<number>(positions.length - 1).fill(0);
    let part = 0;
    let segments: Point2[] = [];
    let drawnPart = -1;

    for (const { point, position } of samples) {
      while (position > positions[part + 1]) {
        part++;
      }
      if (drawnPart !== part) {
        const path = [
          points[part],
          ...(controls.at(part) ?? []),
          points[part + 1],
        ];
        segments =
          path.length === 2
            ? path
            : Array.from({ length: SEGMENTS + 1 }, (_, index) =>
                getPathPoint(path, index / SEGMENTS),
              );
        drawnPart = part;
      }
      errors[part] = Math.max(errors[part], getDistanceTo(segments, point));
    }
    return errors;
  }

  // Cuts each part that is too far in two
  for (;;) {
    const errors = getErrors(knots);
    const newKnots = knots.flatMap((knot, index) => {
      const next = knots.at(index + 1);

      return next !== undefined &&
        errors[index] > ERROR_MAX &&
        next - knot > 2 * SPAN_MIN
        ? [knot, (knot + next) / 2]
        : [knot];
    });
    if (newKnots.length === knots.length) {
      break;
    }
    knots = newKnots;
  }
  // Then removes the points that are not useful
  const countMin = isClosed ? KNOTS_MIN + 1 : 2;

  for (let index = knots.length - 2; index > 0; index--) {
    const fewerKnots = knots.toSpliced(index, 1);

    if (
      fewerKnots.length >= countMin &&
      // A line is not smoother than what it replaces
      (fewerKnots.length > 2 || isClosed) &&
      getErrors(fewerKnots).every((error) => error < ERROR_MAX)
    ) {
      knots = fewerKnots;
    }
  }
  return getPoints(knots);
}

function getDistanceTo(points: Point2[], [x, y]: Point2): number {
  let distance = Infinity;

  for (let index = 1; index < points.length; index++) {
    const [startX, startY] = points[index - 1];
    const dx = points[index][0] - startX;
    const dy = points[index][1] - startY;
    const ratio = Math.min(
      Math.max(
        ((x - startX) * dx + (y - startY) * dy) / (dx * dx + dy * dy || 1),
        0,
      ),
      1,
    );
    distance = Math.min(
      distance,
      Math.hypot(startX + ratio * dx - x, startY + ratio * dy - y),
    );
  }
  return distance;
}

/** Of two infinite lines, each one given by two points. */
function getIntersection(
  [[ax, ay], [bx, by]]: Point2[],
  [[cx, cy], [dx, dy]]: Point2[],
): Point2 | undefined {
  const determinant = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);

  if (Math.abs(determinant) < 1e-9) {
    return;
  }
  const ratio = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / determinant;

  return [ax + ratio * (bx - ax), ay + ratio * (by - ay)];
}

/** In radians, 0 when the three points are on a line. */
function getTurn(before: Point2, point: Point2, after: Point2): number {
  const angle =
    Math.atan2(after[1] - point[1], after[0] - point[0]) -
    Math.atan2(point[1] - before[1], point[0] - before[0]);

  return Math.atan2(Math.sin(angle), Math.cos(angle));
}
