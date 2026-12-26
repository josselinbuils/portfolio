import {
  type AnyShape,
  type Face,
  makeFace,
  measureShapeSurfaceProperties,
  type Shape,
  type Shape3D,
} from 'replicad';

import { type FeatureOf, type Point3, type SeatRef } from '../../types/Feature';
import { type Plane } from '../../types/Model';
import { add, dot, getPlaneAxes, subtract } from '../../utils/plane';
import { resolveSeat } from '../../utils/topologyRefs';
import { FeatureError } from './FeatureError';
import { getPart } from './measure';
import { meshShape } from './meshShape';

const TOLERANCE = 1e-6;

/** Any shape, but as one type that keeps its own when it moves. */
export type MovableShape = Shape<AnyShape['wrapped']>;

/** Returns a moved copy. */
export type Move = <Type extends MovableShape>(shape: Type) => Type;

/** Where two bodies meet. An axis has no outside, so its normal can be reversed. */
type Seat = Plane & { isAxis: boolean };

/** Returns what moves the body of the first seat against the second one. */
export function assemble(
  bodies: ReadonlyMap<string, Shape3D>,
  { angle, distance, isFlipped }: FeatureOf<'assemble'>,
  from: SeatRef,
  to: SeatRef,
): Move {
  const start = getSeat(bodies, from);
  const end = getSeat(bodies, to);
  // Two faces look at each other, and an axis turns as little as possible
  const side =
    start.isAxis || end.isAxis
      ? Math.sign(dot(start.normal, end.normal)) || 1
      : -1;
  const normal = add([0, 0, 0], end.normal, isFlipped ? -side : side);
  const cosine = Math.max(-1, Math.min(dot(start.normal, normal), 1));
  const target = add(end.origin, end.normal, distance);

  return (shape) =>
    shape
      .clone()
      .rotate(
        (Math.acos(cosine) * 180) / Math.PI,
        start.origin,
        1 - Math.abs(cosine) < TOLERANCE
          ? getPlaneAxes(start).x
          : cross(start.normal, normal),
      )
      .translate(subtract(target, start.origin))
      .rotate(angle, target, end.normal);
}

export function getSeat(
  bodies: ReadonlyMap<string, Shape3D>,
  ref: SeatRef,
): Seat {
  const { bodyId, kind } = ref;
  const body = bodies.get(bodyId);
  const mesh = body && meshShape(body);
  const index = mesh ? resolveSeat(ref, mesh) : -1;
  const { axis, normal, shape } =
    getPart(bodies, { bodyId, index, kind }) ?? {};

  if (!mesh || index < 0) {
    throw new FeatureError(
      'A face or an edge it uses no longer exists. Edit it to pick another one.',
    );
  }
  if (normal) {
    return { isAxis: false, normal, origin: getCenter(shape as Face) };
  }
  if (!axis) {
    throw new FeatureError('Pick flat or round faces, or round edges.');
  }
  const { center, direction } = axis;
  // The end of a cylinder tells where the outside is
  const side = mesh.faces
    .filter(({ edges }) => kind === 'edge' && edges.includes(index))
    .map((face) => (face.normal ? dot(face.normal, direction) : 0))
    .find((cosine) => Math.abs(cosine) > 1 - TOLERANCE);

  return {
    isAxis: side === undefined,
    normal: add([0, 0, 0], direction, Math.sign(side ?? 1)),
    origin: center,
  };
}

function cross(a: Point3, b: Point3): Point3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

/** The holes of the face do not move its center. */
function getCenter(face: Face): Point3 {
  const properties = measureShapeSurfaceProperties(makeFace(face.outerWire()));
  const center = properties.centerOfMass;
  properties.delete();

  return center;
}
