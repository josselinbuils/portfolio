import {
  type Face,
  makeFace,
  makeVertex,
  measureArea,
  measureDistanceBetween,
  type Shape3D,
} from 'replicad';

import { type Plane } from '../../../types/Model';
import { cross, dot, normalise, subtract } from '../../../utils/plane';
import { FeatureError } from '../FeatureError';
import { meshShape } from '../meshShape';
import { combineShapes } from '../runBoolean';
import { createBlock, extrude, getHeight, MARGIN } from './blocks';
import { createCore, shrinkCore } from './core';
import { hasFloor, shareWalls } from './measureWalls';
import { SLICE_GAP, sliceMesh } from './sliceMesh';

const PRECISION = 1e-6;

export type Lip = {
  /** What the lid keeps under the cut. */
  solids: Shape3D[];
  /** What the box leaves to it. */
  space: Shape3D[];
};

export type LipOptions = { gap: number; lip: number; plane: Plane };

/** Shares the walls between the box and the lip of its lid. */
export function createLip(body: Shape3D, { gap, lip, plane }: LipOptions): Lip {
  const layer = combineShapes(
    body,
    createBlock(body, plane, -lip, 0),
    'intersect',
    { simplify: true },
  );
  const [tops, bottoms] = [0, -lip].map((height) =>
    getOutlines(layer, plane, height),
  );
  const slices = [-SLICE_GAP, -lip / 2, SLICE_GAP - lip].map((height) =>
    sliceMesh(meshShape(body), plane, height),
  );
  const cores =
    tops.length > 0 && bottoms.length > 0
      ? createPrisms(tops, bottoms, plane, lip).map((solid) =>
          createCore(solid, plane, slices[0]),
        )
      : [];
  const points = cores.flatMap((core) => core.points);

  if (cores.length === 0 || hasFloor(points, slices)) {
    throw new FeatureError(
      'The lip goes into the floor of the box. Make it shorter, or cut higher.',
    );
  }
  const outerPart = shareWalls(points, slices, gap);
  // Something of the box may end under the cut, beside the lip
  const hasNeighbour =
    cores.some(({ isClosed }) => !isClosed) &&
    combineShapes(
      layer,
      cores.map(({ solid }) => solid),
      'cut',
      { simplify: false },
    ).solids.length > 0;
  const solids = cores.flatMap((core) =>
    shrinkCore(core, [outerPart + gap, hasNeighbour ? gap : 0], plane, [
      gap - lip,
      MARGIN,
    ]),
  );

  if (solids.length === 0) {
    throw new Error('There is no room for a lip.');
  }
  return {
    solids,
    space: cores.flatMap((core) =>
      shrinkCore(core, [outerPart, 0], plane, [-lip, MARGIN]),
    ),
  };
}

/** What is inside of the outline of a layer. */
function createPrisms(
  tops: Face[],
  bottoms: Face[],
  plane: Plane,
  lip: number,
): Shape3D[] {
  const [prisms, others] = [tops, bottoms].map((faces) =>
    faces.map((face) => extrude(face, plane, -lip, MARGIN)),
  );
  // A slanted wall is only shared where it is at both heights
  return haveSameOutlines(tops, bottoms, plane)
    ? prisms
    : prisms.flatMap(
        (prism) =>
          combineShapes(prism, others, 'intersect', { simplify: true }).solids,
      );
}

/** The faces of a layer at a height, without the holes that they contain. */
function getOutlines(layer: Shape3D, plane: Plane, height: number): Face[] {
  const faces = layer.faces
    .filter(
      (face) =>
        face.geomType === 'PLANE' &&
        Math.abs(getHeight(face, plane) - height) < PRECISION &&
        Math.abs(dot(normalise(face.normalAt().toTuple()), plane.normal)) >
          1 - PRECISION,
    )
    .map((face) => makeFace(face.outerWire()));

  // What stands inside of a wall is part of it
  return faces.filter(
    (face) =>
      !faces.some(
        (other) =>
          other !== face &&
          measureDistanceBetween(
            makeVertex(face.edges[0].startPoint.toTuple()),
            other,
          ) < PRECISION,
      ),
  );
}

/** Whether the outlines are above each other. */
function haveSameOutlines(
  faces: Face[],
  otherFaces: Face[],
  { normal }: Plane,
): boolean {
  return (
    faces.length === otherFaces.length &&
    faces.every((face) =>
      otherFaces.some((other) => {
        const move = subtract(face.center.toTuple(), other.center.toTuple());

        return (
          Math.hypot(...cross(move, normal)) < PRECISION &&
          Math.abs(measureArea(face) / measureArea(other) - 1) < PRECISION
        );
      }),
    )
  );
}
