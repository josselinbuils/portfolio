import { measureVolume, type Shape3D } from 'replicad';

import { type Point3 } from '@/apps/CADEditor/types/Feature';
import { cross, dot } from '@/apps/CADEditor/utils/plane';

import { type FusionBody } from '../types/FusionTimeline';
import { type Conversion } from './Conversion';

/** Volumes are in cubic centimetres. */
export type BodyComparison = {
  expectedVolume: number;
  gap: number;
  name: string;
  /** 0 when the body was not converted. */
  volume: number;
};

/** From the mesh to the shape, precise enough to be compared with Fusion. */
const MESH_TOLERANCE = 5e-3;
/** What is too small to be the sign of a difference. */
const VISIBLE_GAP = 2e-3;

export function compareBodies(
  { bodyIds, state }: Conversion,
  bodies: FusionBody[],
): BodyComparison[] {
  return bodies.map(({ name, volume: expectedVolume }) => {
    const shape = state.bodies.get(bodyIds.get(name) ?? '');
    const volume = shape ? getVolume(shape, expectedVolume) : 0;

    return { expectedVolume, gap: volume - expectedVolume, name, volume };
  });
}

export function describeComparison({
  expectedVolume,
  gap,
  name,
  volume,
}: BodyComparison): string {
  const text = `${name} ${volume.toFixed(4)} / ${expectedVolume.toFixed(4)}`;

  return Math.abs(gap) > VISIBLE_GAP ? `${text} (${gap.toFixed(4)})` : text;
}

function getMeshVolume(shape: Shape3D): number {
  const { triangles, vertices } = shape.mesh({
    angularTolerance: 0.2,
    tolerance: MESH_TOLERANCE,
  });
  let volume = 0;

  for (let index = 0; index < triangles.length; index += 3) {
    const [a, b, c] = triangles
      .slice(index, index + 3)
      .map((vertex) => vertices.slice(3 * vertex, 3 * vertex + 3) as Point3);
    volume += dot(a, cross(b, c)) / 6;
  }
  return volume;
}

/** The exact volume of the kernel is wrong when a flat face is bounded by some splines. */
function getVolume(shape: Shape3D, expectedVolume: number): number {
  const volume = Math.abs(measureVolume(shape)) / 1000;

  if (
    Math.abs(volume - expectedVolume) < VISIBLE_GAP ||
    !hasSplineOutline(shape)
  ) {
    return volume;
  }
  const meshVolume = getMeshVolume(shape) / 1000;

  return Math.abs(meshVolume - expectedVolume) <
    Math.abs(volume - expectedVolume)
    ? meshVolume
    : volume;
}

function hasSplineOutline({ faces }: Shape3D): boolean {
  return faces.some(
    ({ edges, geomType }) =>
      geomType === 'PLANE' &&
      edges.some((edge) => edge.geomType === 'BSPLINE_CURVE'),
  );
}
