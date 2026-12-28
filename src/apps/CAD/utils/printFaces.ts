import { type Feature, type Point3 } from '../types/Feature';
import { type Body } from '../types/Model';
import { getCreatorId } from './features';
import { dot } from './plane';
import { resolveFace } from './topologyRefs';

/** In millimetres. */
const TOLERANCE = 0.05;

/** Face that touches the bed once this direction points down. Undefined when it is not a flat one. */
export function findLowestFace(
  { faces, vertices }: Body,
  down: Point3,
): number | undefined {
  let level = -Infinity;

  for (let index = 0; index < vertices.length; index += 3) {
    level = Math.max(
      level,
      vertices[index] * down[0] +
        vertices[index + 1] * down[1] +
        vertices[index + 2] * down[2],
    );
  }
  const faceIndex = faces.findIndex(
    ({ center, normal }) =>
      normal !== undefined &&
      dot(normal, down) > 1 - 1e-6 &&
      level - dot(center, down) < TOLERANCE,
  );
  return faceIndex >= 0 ? faceIndex : undefined;
}

/** Side that was chosen for a body to be printed on, as long as it exists. */
export function getPrintDirection(
  features: Feature[],
  body: Body,
): Point3 | undefined {
  const { id } = body;
  const ref = features.find((feature) => feature.id === getCreatorId(id))
    ?.printFaces?.[id];

  return ref && resolveFace(ref, body)?.normal;
}
