import { type Point2 } from '../../../types/Feature';
import { type SliceLine } from './sliceMesh';

/** Where a ray starts from what it leaves, as a mesh is a bit away from round faces. */
export const GAP = 0.2;
/** On one side of an outline. */
const RAY_COUNT = 16;
/** Of the rays, that go away from the outside of a body. */
const MIN_FREE_RAYS = 0.25;

export function getDistance(lines: SliceLine[], point: Point2): number {
  return Math.min(
    ...lines.map(({ end, start }) => {
      const [x, y] = [end[0] - start[0], end[1] - start[1]];
      const [px, py] = [point[0] - start[0], point[1] - start[1]];
      const position = Math.min(
        Math.max((px * x + py * y) / (x ** 2 + y ** 2 || 1), 0),
        1,
      );
      return Math.hypot(px - position * x, py - position * y);
    }),
  );
}

/** Where a ray leaves a slice: at 0 when it starts out of it. */
export function getExit(
  lines: SliceLine[],
  point: Point2,
  direction: Point2,
): { distance: number; isOuter?: boolean } {
  const first = getHits(lines, point, direction)
    .sort((a, b) => a.distance - b.distance)
    .at(0);

  return first?.isLeaving ? first : { distance: 0 };
}

export function isInSlice(lines: SliceLine[], point: Point2): boolean {
  return getHits(lines, point, [1, 0]).length % 2 === 1;
}

/** Whether a point of an outline sees what is around the body, and not only its inside. */
export function isOutside(
  lines: SliceLine[],
  point: Point2,
  normal: Point2,
): boolean {
  const freeRays = Array.from({ length: RAY_COUNT }, (_, index): Point2 => {
    const angle = ((index + 0.5) / RAY_COUNT - 0.5) * Math.PI;
    const [cosine, sine] = [Math.cos(angle), Math.sin(angle)];

    return [
      normal[0] * cosine - normal[1] * sine,
      normal[0] * sine + normal[1] * cosine,
    ];
  }).filter((direction) =>
    // The point may be a bit inside
    getHits(lines, point, direction).every(({ isLeaving }) => isLeaving),
  );

  return freeRays.length >= MIN_FREE_RAYS * RAY_COUNT;
}

function cross([ax, ay]: Point2, [bx, by]: Point2): number {
  return ax * by - ay * bx;
}

function getHits(
  lines: SliceLine[],
  point: Point2,
  direction: Point2,
): { distance: number; isLeaving: boolean; isOuter?: boolean }[] {
  return lines.flatMap(({ end, isOuter, start }) => {
    const [x, y] = [end[0] - start[0], end[1] - start[1]];
    const slope = cross(direction, [x, y]);

    if (slope === 0) {
      return [];
    }
    const toStart: Point2 = [start[0] - point[0], start[1] - point[1]];
    const distance = cross(toStart, [x, y]) / slope;
    const position = cross(toStart, direction) / slope;

    return distance > GAP && position >= 0 && position < 1
      ? // The body is on the left of the line
        [{ distance, isLeaving: slope > 0, isOuter }]
      : [];
  });
}
