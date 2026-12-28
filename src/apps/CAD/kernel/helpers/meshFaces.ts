import { type AnyShape } from 'replicad';

export type MeshOptions = { angularTolerance: number; tolerance: number };

type FacesMesh = ReturnType<AnyShape['mesh']>;

/** Of the tolerances, for the shapes that cannot be meshed precisely. */
const FACTORS = [
  { angularTolerance: 1, tolerance: 1 },
  { angularTolerance: 3, tolerance: 3 },
  { angularTolerance: 3, tolerance: 10 },
  { angularTolerance: 5, tolerance: 30 },
];

/** From the most precise to the least one. */
export function getToleranceSteps({
  angularTolerance,
  tolerance,
}: MeshOptions): MeshOptions[] {
  return FACTORS.map((factors) => ({
    angularTolerance: angularTolerance * factors.angularTolerance,
    tolerance: tolerance * factors.tolerance,
  }));
}

/**
 * Meshes the faces of a shape, with the options that were used. The kernel
 * leaves out some of the faces that it cannot mesh precisely, which makes holes.
 */
export function meshFaces(
  shape: AnyShape,
  preciseOptions: MeshOptions,
): { mesh: FacesMesh; options: MeshOptions } {
  const { length } = shape.faces;
  let result: ReturnType<typeof meshFaces> | undefined;

  for (const options of getToleranceSteps(preciseOptions)) {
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
