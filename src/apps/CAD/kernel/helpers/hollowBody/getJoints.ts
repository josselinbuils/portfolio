import { type Edge, type Face, getOC } from 'replicad';

import { type Point3 } from '../../../types/Feature';
import { add, cross, normalise, subtract } from '../../../utils/plane';

/** Sine of the angle under which two faces go on from each other. */
export const MIN_ANGLE = 1e-3;

/** Edge between two faces. */
export type Joint = {
  edges: Edge[];
  faces: Face[];
  isSmooth: boolean;
  sides: Side[];
};

/** Where an edge is on one of its two faces. */
export type Side = {
  /** Goes away from the edge, on the face. */
  inward: Point3;
  normal: Point3;
};

/** Finds the edges between two faces. */
export function getJoints(faces: Face[]): Joint[] {
  const items = faces.flatMap((face) =>
    face.edges.map((edge) => ({ edge, face })),
  );

  return [...Map.groupBy(items, ({ edge }) => edge.hashCode).values()].flatMap(
    (shared) => {
      const both = shared.map(({ face }) => face);

      // A round face may be on both sides of an edge
      if (both.length !== 2 || both[0] === both[1]) {
        return [];
      }
      const sides = shared.map(({ edge, face }) => getSide(face, edge, 0.5));

      return [
        {
          edges: shared.map(({ edge }) => edge),
          faces: both,
          isSmooth:
            Math.hypot(...subtract(sides[0].normal, sides[1].normal)) <
            MIN_ANGLE,
          sides,
        },
      ];
    },
  );
}

/** At a position along an edge. */
export function getSide(face: Face, edge: Edge, position: number): Side {
  const { TopAbs_Orientation } = getOC();
  const normal = normalise(face.normalAt(edge.pointAt(position)).toTuple());
  const inward = normalise(cross(normal, edge.tangentAt(position).toTuple()));
  const isReversed =
    (edge.wrapped.Orientation() as unknown) ===
    TopAbs_Orientation.TopAbs_REVERSED;

  return { inward: add([0, 0, 0], inward, isReversed ? -1 : 1), normal };
}

/** Groups the faces that are linked to each other by some pairs. */
export function mergeGroups(faces: Face[], pairs: Face[][]): Face[][] {
  return pairs.reduce(
    (groups, pair) => {
      const isTouching = (group: Face[]) =>
        pair.some((face) => group.includes(face));

      return [
        ...groups.filter((group) => !isTouching(group)),
        groups.filter(isTouching).flat(),
      ];
    },
    faces.map((face) => [face]),
  );
}
