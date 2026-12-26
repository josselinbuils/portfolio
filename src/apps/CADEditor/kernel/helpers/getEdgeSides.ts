import {
  type Edge,
  type Face,
  makeVertex,
  measureDistanceBetween,
  type Shape3D,
} from 'replicad';

import { type Point3 } from '../../types/Feature';
import { add, cross, dot, normalise } from '../../utils/plane';

const PROBE = 1e-2;

type EdgeSides = {
  /** Directions that go away from the middle of the edge, on each face. */
  directions: [Point3, Point3];
  faces: [Face, Face];
  /** Whether the body is inside the angle that the faces make. */
  isConvex: boolean;
};

export function getDistanceTo(face: Face, point: Point3): number {
  const vertex = makeVertex(point);
  const distance = measureDistanceBetween(vertex, face);
  vertex.delete();

  return distance;
}

/** Returns undefined when the edge is not between two faces. */
export function getEdgeSides(
  { faces: bodyFaces }: Shape3D,
  edge: Edge,
): EdgeSides | undefined {
  const faces = bodyFaces.filter((face) =>
    face.edges.some(({ hashCode }) => hashCode === edge.hashCode),
  );
  if (faces.length !== 2) {
    return;
  }
  const middle = edge.pointAt(0.5);
  const tangent = normalise(edge.tangentAt(0.5).toTuple());
  const normals = faces.map((face) =>
    normalise(face.normalAt(middle).toTuple()),
  );
  const directions = faces.map((face, index) => {
    const side = normalise(cross(tangent, normals[index]));
    const [distance, oppositeDistance] = [PROBE, -PROBE].map((probe) =>
      getDistanceTo(face, add(middle.toTuple(), side, probe)),
    );
    return distance < oppositeDistance ? side : add([0, 0, 0], side, -1);
  });

  return {
    directions: directions as [Point3, Point3],
    faces: faces as [Face, Face],
    isConvex: dot(directions[0], normals[1]) < 0,
  };
}
