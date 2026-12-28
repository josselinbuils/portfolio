import { type FeatureOf, type Point3 } from '../types/Feature';
import { type Body, type BodyMesh, type Plane } from '../types/Model';
import { add, createPlane, dot } from './plane';
import { resolveFace } from './topologyRefs';

/** Of the body, that is left to the box by default. */
const BOX_RATIO = 0.75;

/** Starts under the center of a body, at its lowest point for the direction of its lid. */
export type CutAxis = Plane & {
  /** Of the body. */
  length: number;
};

type Cut = Pick<FeatureOf<'lid'>, 'bodyId' | 'height' | 'plane'>;

/** Keeps the height of the previous cut, unless it was in another direction. */
export function createCut(
  { bodyId, plane }: Omit<Cut, 'height'>,
  bodies: Body[],
  previousCut?: Cut,
): Cut {
  const axis = findCutAxis({ bodyId, plane }, bodies);
  const previousAxis =
    previousCut?.bodyId === bodyId
      ? findCutAxis(previousCut, bodies)
      : undefined;

  if (previousCut && previousAxis && isSameWay(axis, previousAxis)) {
    return { bodyId, height: previousCut.height, plane };
  }
  const length = axis?.length ?? 0;
  const height = BOX_RATIO * length;
  const roundHeight = Math.round(height);
  const isInBody = roundHeight > 0 && roundHeight < length;

  return { bodyId, height: isInBody ? roundHeight : height, plane };
}

/** Undefined as long as there is no body to cut. */
export function findCutAxis(
  { bodyId, plane }: Omit<Cut, 'height'>,
  bodies: Body[],
): CutAxis | undefined {
  const body = bodies.find(({ id }) => id === bodyId);

  return body && getCutAxis(body, getNormal(plane, bodies));
}

export function getCutAxis({ vertices }: BodyMesh, normal: Point3): CutAxis {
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
  const center = [0, 1, 2].map((axis) => (min[axis] + max[axis]) / 2) as Point3;
  // The mesh is not precise enough for a cut to be exactly on a face
  const lowest = Number(min[3].toFixed(4));

  return {
    length: max[3] - min[3],
    normal,
    origin: add(center, normal, lowest - dot(center, normal)),
  };
}

export function getCutPlane({ normal, origin }: Plane, height: number): Plane {
  return { normal, origin: add(origin, normal, height) };
}

function getNormal(plane: Cut['plane'], bodies: Body[]): Point3 {
  if (typeof plane === 'string') {
    return createPlane(plane).normal;
  }
  const support = bodies.find(({ id }) => id === plane.bodyId);

  return (support && resolveFace(plane, support)?.normal) ?? plane.normal;
}

/** Whether both lids are on the same side. */
function isSameWay(axis: CutAxis | undefined, other: CutAxis): boolean {
  return axis !== undefined && dot(axis.normal, other.normal) > 1 - 1e-6;
}
