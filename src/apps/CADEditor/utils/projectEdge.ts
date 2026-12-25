import { type Point2, type Point3, type SketchShape } from '../types/Feature';
import { type BodyMesh, type MeshEdge, type Plane } from '../types/Model';
import { worldToPlane } from './plane';
import { getDistance } from './sketchEntities';

const PRECISION = 1e4;
const TOLERANCE = 1e-3;

/** What a straight or circular edge gives on the plane of a sketch, if it still is a line or a circle there. */
export function projectEdge(
  { lines }: BodyMesh,
  { count, start }: MeshEdge,
  plane: Plane,
): SketchShape | undefined {
  // The lines hold both ends of each segment
  const points = Array.from({ length: count / 2 + 1 }, (_, index) => {
    const position = 3 * (start + Math.min(2 * index, count - 1));
    const point = Array.from(lines.slice(position, position + 3)) as Point3;

    return worldToPlane(plane, point);
  });
  const ends: Point2[] = [points[0], points[points.length - 1]];
  const length = getDistance(ends[0], ends[1]);

  if (length > TOLERANCE) {
    // A point between the ends is on the line when it does not make the way longer
    const isStraight = points.every(
      (point) =>
        getDistance(ends[0], point) + getDistance(point, ends[1]) <
        length + TOLERANCE ** 2,
    );
    return isStraight
      ? {
          points: ends.map((point) => point.map(round) as Point2),
          type: 'line',
        }
      : undefined;
  }
  // The points of a circle are evenly spread, the last one being the first one
  const [x, y] = [0, 1].map(
    (axis) =>
      points.slice(1).reduce((sum, point) => sum + point[axis], 0) /
      (points.length - 1),
  );
  const radius = getDistance(ends[0], [x, y]);
  const isCircle =
    radius > TOLERANCE &&
    points.every(
      (point) => Math.abs(getDistance(point, [x, y]) - radius) < TOLERANCE,
    );

  return isCircle
    ? { diameter: round(2 * radius), type: 'circle', x: round(x), y: round(y) }
    : undefined;
}

/** Without the noise of the mesh, nor negative zeros. */
function round(value: number): number {
  return Math.round(value * PRECISION) / PRECISION + 0;
}
