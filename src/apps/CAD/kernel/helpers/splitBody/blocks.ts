import {
  basicFaceExtrusion,
  type Face,
  makePolygon,
  type Shape3D,
  Vector,
} from 'replicad';

import { type Point3 } from '../../../types/Feature';
import { type Plane } from '../../../types/Model';
import {
  add,
  dot,
  planeToWorld,
  subtract,
  worldToPlane,
} from '../../../utils/plane';

/** How far the solids that cut a body go beyond it. */
export const MARGIN = 1;

/** Wider than the body, between two heights above a plane. */
export function createBlock(
  body: Shape3D,
  plane: Plane,
  from: number,
  to: number,
): Shape3D {
  const reach = getReach(body);
  const [x, y] = worldToPlane(plane, body.boundingBox.center);
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([right, up]) =>
    planeToWorld(plane, [x + right * reach, y + up * reach]),
  );

  return extrude(makePolygon(corners), plane, from, to);
}

/** Between two heights above a plane that the face is parallel to. */
export function extrude(
  face: Face,
  plane: Plane,
  from: number,
  to: number,
): Shape3D {
  const move = (distance: number) => add([0, 0, 0], plane.normal, distance);

  return basicFaceExtrusion(
    face.clone().translate(move(from - getHeight(face, plane))),
    new Vector(move(to - from)),
  );
}

/** Above a plane that the face is parallel to. */
export function getHeight(face: Face, plane: Plane): number {
  return getPointHeight(face.center.toTuple(), plane);
}

export function getPointHeight(
  point: Point3,
  { normal, origin }: Plane,
): number {
  return dot(subtract(point, origin), normal);
}

export function getReach({ boundingBox }: Shape3D): number {
  const { depth, height, width } = boundingBox;
  return Math.hypot(depth, height, width) + MARGIN;
}
