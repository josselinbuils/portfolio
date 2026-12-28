import { type Point3 } from '../../../types/Feature';
import { add, dot } from '../../../utils/plane';
import { getPoint, type PrintMesh } from './getPrintMesh';

/** Of the angle between both sides of a wall, about 15°. */
const MIN_COSINE = 0.966;
/** In millimetres. The end of a wedge is not a wall, where both sides meet closer than this. */
const MIN_DEPTH = 3;
const MIN_PIECE_SIZE = 1;
/** Large triangles are cut so that there are not many more pieces. */
const PIECE_COUNT = 100_000;
const OFFSET = 1e-3;

/** The triangles are small enough to have a single thickness. Infinite when there is no other side. */
export type Walls = { corners: Float32Array; thicknesses: Float32Array };

/** Goes through the body from each part of its surface, up to the other side. */
export function measureWalls({
  areas,
  corners,
  normals,
  tree,
}: PrintMesh): Walls {
  const area = areas.reduce((sum, value) => sum + value, 0);
  const maxSize = Math.max(MIN_PIECE_SIZE, Math.sqrt((4 * area) / PIECE_COUNT));
  const pieces: number[] = [];
  const thicknesses: number[] = [];

  for (let triangle = 0; triangle < areas.length; triangle++) {
    const normal = getPoint(normals, triangle);
    const inside = add([0, 0, 0], normal, -1);
    const triangles = [
      {
        area: areas[triangle],
        points: [0, 1, 2].map((corner) =>
          getPoint(corners, 3 * triangle + corner),
        ),
      },
    ];

    while (areas[triangle] > 0 && triangles.length > 0) {
      const {
        area: pieceArea,
        points: [a, b, c],
      } = triangles.pop()!;
      const sides = [
        [a, b, c],
        [b, c, a],
        [c, a, b],
      ].map((points) => ({
        length: Math.hypot(...add(points[1], points[0], -1)),
        points,
      }));
      const { length, points } = sides.reduce((longest, side) =>
        side.length > longest.length ? side : longest,
      );

      // The slivers of a curved face stay long
      if (length > maxSize && pieceArea > maxSize ** 2 / 4) {
        const [from, to, other] = points;
        const middle = from.map(
          (value, axis) => (value + to[axis]) / 2,
        ) as Point3;
        triangles.push(
          { area: pieceArea / 2, points: [from, middle, other] },
          { area: pieceArea / 2, points: [middle, to, other] },
        );
        continue;
      }
      const center = a.map(
        (value, axis) => (value + b[axis] + c[axis]) / 3,
      ) as Point3;
      const hit = tree.castRay(add(center, inside, OFFSET), inside);
      const cosine = hit ? -dot(getPoint(normals, hit.triangle), normal) : 0;
      const isWall =
        hit !== undefined &&
        cosine > MIN_COSINE &&
        // Rounded, it can be a little over 1
        hit.distance * cosine >
          MIN_DEPTH * Math.sqrt(Math.max(0, 1 - cosine ** 2));

      pieces.push(...a, ...b, ...c);
      thicknesses.push(isWall ? hit.distance + OFFSET : Infinity);
    }
  }
  return {
    corners: new Float32Array(pieces),
    thicknesses: new Float32Array(thicknesses),
  };
}
