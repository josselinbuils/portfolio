import { DoubleSide, Ray, Triangle, Vector3 } from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

import { createRandom } from '@/apps/shared/utils/createRandom';

import { createTree } from './bakeLight';
import { type Part } from './createParts';

/** In metres, above the surfaces. */
const MARGIN = 0.0025;

/** Only leaves what can be seen from one of the eyes, and what touches it. */
export function removeHiddenTriangles(parts: Part[], eyes: Vector3[]): void {
  const tree = createTree(parts);
  const ray = new Ray();
  const triangle = new Triangle();
  const point = new Vector3();
  const random = createRandom(1);

  // The ceiling keeps the sun out
  for (const part of parts.filter(({ material }) => material !== 'headliner')) {
    const { attributes, index } = part.geometry;
    const indices = Array.from(index!.array);
    const isSeen = Array.from({ length: indices.length / 3 }, (_, position) => {
      const [a, b, c] = indices.slice(3 * position, 3 * position + 3);

      triangle.setFromAttributeAndIndices(attributes.position, a, b, c);

      return eyes.some((eye) => {
        // From anywhere on it
        point
          .lerpVectors(triangle.b, triangle.c, random())
          .lerp(triangle.a, 1 - Math.sqrt(random()));
        ray.direction.subVectors(eye, point).normalize();
        ray.origin.copy(point).addScaledVector(ray.direction, MARGIN);

        return !tree.raycastFirst(
          ray,
          DoubleSide,
          0,
          ray.origin.distanceTo(eye),
        );
      });
    });

    const places = Array.from(
      { length: attributes.position.count },
      (_, vertex) =>
        point
          .fromBufferAttribute(attributes.position, vertex)
          .multiplyScalar(1e4)
          .round()
          .toArray()
          .join(),
    );
    // A bit of a triangle may be seen where no ray went
    const seenPlaces = new Set(
      indices
        .filter((_, position) => isSeen[Math.floor(position / 3)])
        .map((vertex) => places[vertex]),
    );
    const isKept = isSeen.map((_, position) =>
      indices
        .slice(3 * position, 3 * position + 3)
        .some((vertex) => seenPlaces.has(places[vertex])),
    );

    part.geometry.setIndex(
      indices.filter((_, position) => isKept[Math.floor(position / 3)]),
    );
    part.geometry = mergeVertices(part.geometry);
  }
}
