import { type Point3 } from '../../../types/Feature';
import { type BodyMesh } from '../../../types/Model';
import { cross, dot, subtract } from '../../../utils/plane';

/** Adds the angles under which the point sees the triangles: a full turn from inside. */
export function isInMesh(
  point: Point3,
  { triangles, vertices }: BodyMesh,
): boolean {
  let angle = 0;

  for (let index = 0; index < triangles.length; index += 3) {
    const [a, b, c] = [0, 1, 2].map((corner) => {
      const start = 3 * triangles[index + corner];
      return subtract(
        [...vertices.subarray(start, start + 3)] as Point3,
        point,
      );
    });
    const [lengthA, lengthB, lengthC] = [a, b, c].map((side) =>
      Math.hypot(...side),
    );

    angle +=
      2 *
      Math.atan2(
        dot(a, cross(b, c)),
        lengthA * lengthB * lengthC +
          dot(a, b) * lengthC +
          dot(b, c) * lengthA +
          dot(c, a) * lengthB,
      );
  }
  return Math.abs(angle) > 2 * Math.PI;
}
