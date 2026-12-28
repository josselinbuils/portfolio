import { type Point2 } from '../../../types/Feature';
import { getDistance, isInSlice } from './rays';
import { type SliceLine } from './sliceMesh';

/** Along each side of a slice. */
const POSITION_COUNT = 40;
/** Between the places that are tried. */
const RADIUS_STEP = 0.1;

type Place = { point: Point2; radius: number };

/** Finds two places far from each other where a circle fits in all of the slices. */
export function placePins(
  slices: SliceLine[][],
  radius: number,
): { maxRadius: number; points?: Point2[] } {
  const places = getPlaces(slices);
  const points = findPair(places, radius);
  let maxRadius = radius;

  while (maxRadius > 0 && !findPair(places, maxRadius)) {
    maxRadius -= RADIUS_STEP;
  }
  return { maxRadius, points };
}

function findFarthest(points: Point2[], from: Point2): Point2 {
  return points.reduce((farthest, point) =>
    getLength(point, from) > getLength(farthest, from) ? point : farthest,
  );
}

function findPair(places: Place[], radius: number): Point2[] | undefined {
  const points = places
    .filter((place) => place.radius >= radius)
    .map(({ point }) => point);

  if (points.length === 0) {
    return;
  }
  const center = [0, 1].map(
    (axis) =>
      points.reduce((sum, point) => sum + point[axis], 0) / points.length,
  ) as Point2;
  const first = findFarthest(points, center);
  const second = findFarthest(points, first);

  return getLength(first, second) > 4 * radius ? [first, second] : undefined;
}

function getLength(a: Point2, b: Point2): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function getPlaces(slices: SliceLine[][]): Place[] {
  const points = slices[0].map(({ start }) => start);
  const [xs, ys] = [0, 1].map((axis) => {
    const values = points.map((point) => point[axis]);
    const [min, max] = [Math.min(...values), Math.max(...values)];

    return Array.from(
      { length: POSITION_COUNT },
      (_, index) => min + ((index + 0.5) / POSITION_COUNT) * (max - min),
    );
  });

  return xs
    .flatMap((x) => ys.map((y): Point2 => [x, y]))
    .filter((point) => slices.every((lines) => isInSlice(lines, point)))
    .map((point) => ({
      point,
      radius: Math.min(...slices.map((lines) => getDistance(lines, point))),
    }));
}
