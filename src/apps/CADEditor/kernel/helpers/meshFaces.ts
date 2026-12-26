import { type AnyShape } from 'replicad';

type FacesMesh = ReturnType<AnyShape['mesh']>;
type MeshOptions = { angularTolerance: number; tolerance: number };

/** Of the tolerances, for the shapes that cannot be meshed precisely. */
const FACTORS = [
  { angularTolerance: 1, tolerance: 1 },
  { angularTolerance: 3, tolerance: 3 },
  { angularTolerance: 3, tolerance: 10 },
  { angularTolerance: 5, tolerance: 30 },
];

/**
 * Meshes the faces of a shape, with the options that were used. The kernel
 * leaves out some of the faces that it cannot mesh precisely, which makes holes.
 */
export function meshFaces(
  shape: AnyShape,
  { angularTolerance, tolerance }: MeshOptions,
): { mesh: FacesMesh; options: MeshOptions } {
  const { length } = shape.faces;
  let result: ReturnType<typeof meshFaces> | undefined;

  for (const factors of FACTORS) {
    const options = {
      angularTolerance: angularTolerance * factors.angularTolerance,
      tolerance: tolerance * factors.tolerance,
    };
    const mesh = shape.mesh(options);

    if (countFaces(mesh) >= length) {
      return { mesh, options };
    }
    result ??= { mesh, options };
  }
  return result!;
}

function countFaces({ faceGroups }: FacesMesh): number {
  return new Set(
    faceGroups.filter(({ count }) => count > 0).map(({ faceId }) => faceId),
  ).size;
}
