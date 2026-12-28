import { type Point3 } from '../../../types/Feature';
import { type BodyMesh, type MeshFace } from '../../../types/Model';
import { add, cross, normalise, subtract } from '../../../utils/plane';

/** Of the points that are looked for between the walls, compared with the thickness. */
const DEPTH = 1.15;
/** Of the whole body, then of each face at least. */
const SAMPLES = 3000;
const FACE_SAMPLES = 20;
/** Spreads points evenly, whatever their number. */
const SPREAD = [0.8191725134, 0.6710436067, 0.5497004779];

/** The space between the walls follows a face when it has some points under it. */
export type Wall = {
  hashCode: number;
  /** Point of this space, unless it is very narrow. */
  innerPoint?: Point3;
};

/** The body is too thin along the other faces. */
export function findWalls(
  mesh: BodyMesh,
  faces: MeshFace[],
  thickness: number,
  isInside: (point: Point3) => boolean,
  isDeepInside: (point: Point3) => boolean,
): Wall[] {
  const areas = faces.map((face) => getAreas(mesh, face));
  const total = areas.reduce((sum, items) => sum + (items.at(-1) ?? 0), 0);

  return faces.flatMap((face, index) => {
    const area = areas[index].at(-1) ?? 0;
    const count =
      area > 0 ? Math.max((SAMPLES * area) / total, FACE_SAMPLES) : 0;
    let wall: Wall | undefined;

    for (let rank = 1; rank <= count && !wall?.innerPoint; rank++) {
      const { normal, point } = getSample(mesh, face, areas[index], rank);

      if (isInside(add(point, normal, -thickness))) {
        const innerPoint = add(point, normal, -DEPTH * thickness);

        wall = {
          hashCode: face.hashCode,
          innerPoint: isDeepInside(innerPoint) ? innerPoint : undefined,
        };
      }
    }
    return wall ? [wall] : [];
  });
}

/** Of the triangles of a face, each with the ones before. */
function getAreas({ triangles, vertices }: BodyMesh, face: MeshFace): number[] {
  let sum = 0;

  return Array.from({ length: face.count / 3 }, (_, index) => {
    const [a, b, c] = getCorners(vertices, triangles, face, index);
    sum += Math.hypot(...cross(subtract(b, a), subtract(c, a)));
    return sum;
  });
}

function getCorners(
  coordinates: Float32Array,
  triangles: Uint32Array,
  { start }: MeshFace,
  index: number,
): Point3[] {
  return [0, 1, 2].map((corner) => {
    const position = 3 * triangles[start + 3 * index + corner];
    return [...coordinates.subarray(position, position + 3)] as Point3;
  });
}

function getSample(
  { normals, triangles, vertices }: BodyMesh,
  face: MeshFace,
  areas: number[],
  rank: number,
): { normal: Point3; point: Point3 } {
  const [u, v, w] = SPREAD.map((step) => (rank * step) % 1);
  const [x, y] = u + v > 1 ? [1 - u, 1 - v] : [u, v];
  const index = areas.findIndex((area) => area >= w * areas.at(-1)!);
  const [point, normal] = [vertices, normals].map((coordinates) => {
    const [a, b, c] = getCorners(coordinates, triangles, face, index);
    return add(add(add([0, 0, 0], a, 1 - x - y), b, x), c, y);
  });

  return { normal: normalise(normal), point };
}
