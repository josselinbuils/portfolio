import { type Point3 } from '../../../types/Feature';
import { type BodyMesh, type MeshFace } from '../../../types/Model';

/** The distance from a point to some faces, or 0 as soon as it is under a limit. */
export type GetDistance = (point: Point3, limit: number) => number;

type Group = { bounds: Float64Array; triangles: Triangle[] };

/** Three corners in a row, as nine numbers. */
type Triangle = Float64Array;

export function createDistanceField(
  mesh: BodyMesh,
  faces: MeshFace[],
): GetDistance {
  const groups = faces.map((face): Group => {
    const triangles = getTriangles(mesh, face);
    return { bounds: getBounds(triangles), triangles };
  });

  return (point, limit) => {
    const min = limit ** 2;
    let distance = Infinity;

    for (const { bounds, triangles } of groups) {
      if (getSquaredBoxDistance(point, bounds) < distance) {
        for (const triangle of triangles) {
          distance = Math.min(distance, getSquaredDistance(point, triangle));

          if (distance < min) {
            return 0;
          }
        }
      }
    }
    return Math.sqrt(distance);
  };
}

function getBounds(triangles: Triangle[]): Float64Array {
  const bounds = new Float64Array(6).fill(Infinity).fill(-Infinity, 3);

  triangles.forEach((triangle) =>
    triangle.forEach((value, index) => {
      const axis = index % 3;
      bounds[axis] = Math.min(bounds[axis], value);
      bounds[axis + 3] = Math.max(bounds[axis + 3], value);
    }),
  );
  return bounds;
}

function getSquaredBoxDistance(point: Point3, bounds: Float64Array): number {
  let distance = 0;

  for (let axis = 0; axis < 3; axis++) {
    const gap = Math.max(
      bounds[axis] - point[axis],
      point[axis] - bounds[axis + 3],
      0,
    );
    distance += gap * gap;
  }
  return distance;
}

/** Plain numbers, as it is what takes the most time. */
function getSquaredDistance([x, y, z]: Point3, triangle: Triangle): number {
  const ax = triangle[0];
  const ay = triangle[1];
  const az = triangle[2];
  const bx = triangle[3];
  const by = triangle[4];
  const bz = triangle[5];
  const cx = triangle[6];
  const cy = triangle[7];
  const cz = triangle[8];
  const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
  const ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
  const nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const area = nx * nx + ny * ny + nz * nz;
  let isAbove = area > 0;
  let distance = Infinity;

  const measureSide = (
    px: number,
    py: number,
    pz: number,
    qx: number,
    qy: number,
    qz: number,
  ) => {
    const sx = qx - px;
    const sy = qy - py;
    const sz = qz - pz;
    const ox = x - px;
    const oy = y - py;
    const oz = z - pz;

    if (
      (sy * oz - sz * oy) * nx +
        (sz * ox - sx * oz) * ny +
        (sx * oy - sy * ox) * nz <
      0
    ) {
      const length = sx * sx + sy * sy + sz * sz;
      const ratio =
        length > 0
          ? Math.min(Math.max((ox * sx + oy * sy + oz * sz) / length, 0), 1)
          : 0;
      isAbove = false;
      distance = Math.min(
        distance,
        (ox - ratio * sx) ** 2 +
          (oy - ratio * sy) ** 2 +
          (oz - ratio * sz) ** 2,
      );
    }
  };
  measureSide(ax, ay, az, bx, by, bz);
  measureSide(bx, by, bz, cx, cy, cz);
  measureSide(cx, cy, cz, ax, ay, az);

  return isAbove
    ? ((x - ax) * nx + (y - ay) * ny + (z - az) * nz) ** 2 / area
    : distance;
}

function getTriangles(
  { triangles, vertices }: BodyMesh,
  { count, start }: MeshFace,
): Triangle[] {
  return Array.from({ length: count / 3 }, (_, index) =>
    Float64Array.from(
      { length: 9 },
      (__, position) =>
        vertices[
          3 * triangles[start + 3 * index + Math.floor(position / 3)] +
            (position % 3)
        ],
    ),
  );
}
