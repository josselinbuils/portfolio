import { type FeatureOf, type Point3 } from '../types/Feature';
import { type Body, type BodyMesh, type Plane } from '../types/Model';
import { add, createPlane, dot, scale } from './plane';
import { resolveFace } from './topologyRefs';

/** Of the body, that is left to the box by default. */
const BOX_RATIO = 0.75;

/**
 * Goes from the lowest point of a body to its lid, or down from the face that
 * the cut is measured from.
 */
export type CutAxis = Plane & {
  /** Of the body along it. */
  length: number;
};

type Cut = Pick<FeatureOf<'lid'>, 'bodyId' | 'height' | 'isFromFace' | 'plane'>;

/** Keeps the height of the previous cut, unless it was in another direction. */
export function createCut(
  { bodyId, plane }: Pick<Cut, 'bodyId' | 'plane'>,
  bodies: Body[],
  previousCut?: Cut,
): Cut {
  const isFromFace = typeof plane !== 'string' && plane.bodyId === bodyId;
  const axis = findCutAxis({ bodyId, isFromFace, plane }, bodies);
  const previousAxis =
    previousCut?.bodyId === bodyId
      ? findCutAxis(previousCut, bodies)
      : undefined;

  if (
    axis &&
    previousCut &&
    previousAxis &&
    previousCut.height < axis.length &&
    isSameWay(axis, previousAxis)
  ) {
    return { bodyId, height: previousCut.height, isFromFace, plane };
  }
  const length = axis?.length ?? 0;
  const height = (isFromFace ? 1 - BOX_RATIO : BOX_RATIO) * length;
  const roundHeight = Math.round(height);
  const isInBody = roundHeight > 0 && roundHeight < length;

  return {
    bodyId,
    height: isInBody ? roundHeight : height,
    isFromFace,
    plane,
  };
}

/** Undefined as long as there is no body to cut. */
export function findCutAxis(
  { bodyId, isFromFace, plane }: Omit<Cut, 'height'>,
  bodies: Body[],
): CutAxis | undefined {
  const body = bodies.find(({ id }) => id === bodyId);

  return body && getCutAxis(body, getLidSide(plane, bodies), isFromFace);
}

export function getCutAxis(
  { vertices }: BodyMesh,
  { normal, origin: faceCenter }: Plane,
  isFromFace = false,
): CutAxis {
  const min = [Infinity, Infinity, Infinity, Infinity];
  const max = min.map((value) => -value);

  for (let index = 0; index < vertices.length; index += 3) {
    const point = [0, 1, 2].map((axis) => vertices[index + axis]) as Point3;

    // The last one is the height along the axis
    [...point, dot(point, normal)].forEach((value, axis) => {
      min[axis] = Math.min(min[axis], value);
      max[axis] = Math.max(max[axis], value);
    });
  }
  const center = isFromFace
    ? faceCenter
    : ([0, 1, 2].map((axis) => (min[axis] + max[axis]) / 2) as Point3);
  const height = dot(center, normal);
  // The mesh is not precise enough for a cut to be exactly on a face
  const start = Number((isFromFace ? height : min[3]).toFixed(4));

  return {
    length: (isFromFace ? height : max[3]) - min[3],
    normal: isFromFace ? scale(normal, -1) : normal,
    origin: add(center, normal, start - height),
  };
}

export function getCutPlane({ normal, origin }: Plane, height: number): Plane {
  return { normal, origin: add(origin, normal, height) };
}

function getLidSide(plane: Cut['plane'], bodies: Body[]): Plane {
  if (typeof plane === 'string') {
    return createPlane(plane);
  }
  const support = bodies.find(({ id }) => id === plane.bodyId);
  const { center, normal = plane.normal } =
    (support && resolveFace(plane, support)) ?? plane;

  return { normal, origin: center };
}

/** Whether both lids are on the same side. */
function isSameWay(axis: CutAxis | undefined, other: CutAxis): boolean {
  return axis !== undefined && dot(axis.normal, other.normal) > 1 - 1e-6;
}
