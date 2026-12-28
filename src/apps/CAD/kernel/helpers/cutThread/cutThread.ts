import {
  cast,
  type Face,
  makePolygon,
  revolution,
  type Shape3D,
} from 'replicad';

import { type FeatureOf, type Point2 } from '../../../types/Feature';
import { add, dot, getPlaneAxes, subtract } from '../../../utils/plane';
import {
  type Cylinder,
  getThreadCylinder,
  getThreadSizes,
} from '../../../utils/threads';
import { resolveSeat } from '../../../utils/topologyRefs';
import { FeatureError } from '../FeatureError';
import { findShape } from '../findShape';
import { getCylinder } from '../getCylinder';
import { getExactEdge } from '../getExactEdge';
import { getVolume } from '../getVolume';
import { meshShape } from '../meshShape';
import { runBoolean } from '../runBoolean';
import {
  createSolid,
  createThreadFace,
  type ThreadFrame,
} from './createThreadFace';
import { evaluate, getThreadCells } from './getThreadCells';

/** Length of the shortest threads, in turns. */
const TURNS_MIN = 2;
/** Of what is between the thread and the rest of the body, in turns. */
const THICKNESS = 0.1;
const TOLERANCE = 1e-3;

/** Cuts a thread in a cylinder, or adds one in a hole. */
export function cutThread(body: Shape3D, thread: FeatureOf<'thread'>): Shape3D {
  const { isLeftHanded, isWhole, pitch, play } = thread;
  const cylinder = getExactCylinder(body, thread);

  if (!cylinder) {
    throw new FeatureError(
      'The cylinder of the thread no longer exists. Edit it to click another one.',
    );
  }
  const { direction, end, isInside, origin, radius, start } = cylinder;
  const length = isWhole
    ? cylinder.length
    : Math.min(thread.length, cylinder.length);
  const isThrough = end.isOpen && length > cylinder.length - TOLERANCE;
  const { depth, width } = getThreadSizes(pitch);
  /** Of the groove of a screw, or of the hole of a nut. */
  const outerRadius = isInside ? radius + play / 2 : radius;
  const margin = THICKNESS * pitch;
  /** Where the thread meets the rest of the body. */
  const seam = isInside ? outerRadius + margin : outerRadius - depth - margin;

  if (length < TURNS_MIN * pitch) {
    throw new FeatureError(
      'The cylinder is too short for this thread. Choose a smaller pitch.',
    );
  }
  if (outerRadius - depth - margin <= 0) {
    throw new FeatureError(
      'The cylinder is too thin for this thread. Choose a smaller pitch.',
    );
  }
  const { x, y } = getPlaneAxes({ normal: direction });
  const frame: ThreadFrame = {
    direction,
    origin,
    pitch,
    x,
    y: isLeftHanded ? subtract([0, 0, 0], y) : y,
  };
  const turn = (profile: Point2[]) =>
    revolution(
      makePolygon(
        profile.map(([distance, height]) =>
          add(add(origin, x, distance), direction, height),
        ),
      ),
      origin,
      direction,
    );
  const createRing = (from: number, to: number) =>
    turn([
      [seam, from],
      [radius, from],
      [radius, to],
      [seam, to],
    ]);
  const ring = createRing(0, length);
  const common = runBoolean(body, ring, 'intersect');

  if (getVolume(common) < (1 - TOLERANCE) * getVolume(ring)) {
    throw new FeatureError(
      'The wall is too thin for this thread, or it has an opening. Choose a smaller pitch.',
    );
  }
  // The groove goes through what makes the ends of a screw narrower
  const [startChamfer, endChamfer] = isInside
    ? [0, 0]
    : [start.chamfer, isThrough ? end.chamfer : 0];
  const rest = runBoolean(
    body,
    createRing(-startChamfer, length + endChamfer),
    'cut',
  );
  const cells = getThreadCells({
    depth,
    height: length,
    isInside,
    length: isThrough ? undefined : length - margin,
    pitch,
    radius: outerRadius,
    width,
  });
  const getRadius = (height: number) =>
    cells.flatMap(({ corners, radius: cellRadius }) =>
      corners
        .filter((corner) => Math.abs(corner[1] - height) < TOLERANCE)
        .map((corner) => evaluate(cellRadius, corner)),
    )[0];
  // What closes the thread, on the side of the rest of the body
  const { faces } = turn([
    [seam, 0],
    [getRadius(0), 0],
    [getRadius(length), length],
    [seam, length],
  ]);
  const solid = cast(
    createSolid([
      ...cells.map((cell) => createThreadFace(cell, frame)),
      ...faces
        .filter(
          (face) =>
            face.geomType === 'PLANE' ||
            Math.abs((getCylinder(face)?.radius ?? 0) - seam) < TOLERANCE,
        )
        .map(({ wrapped }) => wrapped),
    ]),
  ) as Shape3D;

  // Before the kernel changes them
  const volumes = [rest, solid].map(getVolume);
  const result = runBoolean(rest, solid, 'join');
  const difference = getVolume(result) - volumes[0] - volumes[1];

  // The kernel sometimes gives a valid body that lacks a part
  if (Math.abs(difference) > TOLERANCE * volumes[1]) {
    throw new Error('The thread is not joined to the body.');
  }
  return result;
}

/** The mesh tells where it is, but only with 7 digits. */
function getExactCylinder(
  body: Shape3D,
  thread: FeatureOf<'thread'>,
): Cylinder | undefined {
  const mesh = meshShape(body);
  const cylinder = getThreadCylinder(thread, mesh);

  if (!cylinder) {
    return;
  }
  const { edges, hashCode } = mesh.faces[resolveSeat(thread.on!, mesh)];
  const exact = getCylinder(
    cast(findShape(body, 'TopAbs_FACE', hashCode)!) as Face,
  );
  if (!exact) {
    return;
  }
  const { center, radius } = exact;
  const side = Math.sign(dot(exact.direction, cylinder.direction));
  const direction = add([0, 0, 0], exact.direction, side);
  const heights = edges.flatMap((edge) =>
    getExactEdge(
      findShape(body, 'TopAbs_EDGE', mesh.edges[edge].hashCode)!,
      1,
    ).points.map((point) => dot(subtract(point, center), direction)),
  );
  const start = Math.min(...heights);

  return {
    ...cylinder,
    direction,
    length: Math.max(...heights) - start,
    origin: add(center, direction, start),
    radius,
  };
}
