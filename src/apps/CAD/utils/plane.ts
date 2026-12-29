import { type BasePlane, type Point2, type Point3 } from '../types/Feature';
import { type Plane } from '../types/Model';

const BASE_PLANE_NORMALS: Record<BasePlane, Point3> = {
  XY: [0, 0, 1],
  XZ: [0, -1, 0],
  YZ: [1, 0, 0],
};

export function add(point: Point3, direction: Point3, distance = 1): Point3 {
  return point.map(
    (value, axis) => value + direction[axis] * distance,
  ) as Point3;
}

/** The origin is the projection of the world's one, so sketches keep world coordinates. */
export function createPlane(
  support: BasePlane | { center: Point3; normal: Point3 },
  offset = 0,
): Plane {
  const { center, normal } =
    typeof support === 'string'
      ? { center: [0, 0, 0] as Point3, normal: BASE_PLANE_NORMALS[support] }
      : support;

  return { normal, origin: scale(normal, dot(center, normal) + offset) };
}

export function cross(a: Point3, b: Point3): Point3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function dot(a: Point3, b: Point3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/** From a point to a plane, along a direction that may not be its normal. */
export function getDistanceAlong(
  direction: Point3,
  point: Point3,
  { normal, origin }: Plane,
): number {
  return dot(subtract(origin, point), normal) / dot(direction, normal);
}

/** The horizontal axis is parallel to the ground, the vertical one points up. */
export function getPlaneAxes({ normal }: Pick<Plane, 'normal'>): {
  x: Point3;
  y: Point3;
} {
  const [nx, ny, nz] = normal;
  const length = Math.hypot(nx, ny);
  const x: Point3 = length < 1e-6 ? [1, 0, 0] : [-ny / length, nx / length, 0];

  return {
    x,
    y: [-nz * x[1], nz * x[0], nx * x[1] - ny * x[0]],
  };
}

export function normalise(vector: Point3): Point3 {
  return scale(vector, 1 / Math.hypot(...vector));
}

export function planeToWorld(plane: Plane, [px, py]: Point2): Point3 {
  const { x, y } = getPlaneAxes(plane);

  return plane.origin.map(
    (value, axis) => value + px * x[axis] + py * y[axis],
  ) as Point3;
}

export function scale(vector: Point3, factor: number): Point3 {
  return vector.map((value) => value * factor) as Point3;
}

export function subtract(a: Point3, b: Point3): Point3 {
  return a.map((value, axis) => value - b[axis]) as Point3;
}

export function worldToPlane(plane: Plane, point: Point3): Point2 {
  const { x, y } = getPlaneAxes(plane);
  const relative = subtract(point, plane.origin);

  return [dot(relative, x), dot(relative, y)];
}
