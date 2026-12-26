import { compoundShapes, exportSTEP, type Shape3D } from 'replicad';

import { MATERIALS } from '../../constants';
import { type BodyLook, type FileFormat } from '../../types/Feature';
import { meshFaces } from './meshFaces';
import { write3MF } from './threeMF/write3MF';

export type ExportedBody = Required<BodyLook> & { name: string };

/** Of the meshes, in millimetres and radians. */
const MESH_OPTIONS = { angularTolerance: 0.1, tolerance: 0.01 };

export async function exportBodies(
  format: FileFormat,
  bodies: (ExportedBody & { shape: Shape3D })[],
): Promise<Blob> {
  switch (format) {
    case '3mf':
      return write3MF(
        bodies.map(({ shape, ...body }) => ({
          ...body,
          mesh: meshFaces(shape, MESH_OPTIONS).mesh,
        })),
      );
    case 'step':
      return fixColors(
        exportSTEP(
          bodies.map(({ color, material, name, shape }) => ({
            alpha: MATERIALS[material].opacity,
            color,
            name,
            shape,
          })),
        ),
      );
    case 'stl': {
      const shape = compoundShapes(bodies.map((body) => body.shape.clone()));

      return shape.blobSTL({
        ...meshFaces(shape, MESH_OPTIONS).options,
        binary: true,
      });
    }
  }
}

/** The colors are lighter in the file, as the kernel gets them as linear ones. */
async function fixColors(file: Blob): Promise<Blob> {
  const text = await file.text();

  return new Blob(
    [
      text.replace(
        /(COLOUR_RGB\s*\('[^']*',)([^)]*)/g,
        (_, start: string, components: string) =>
          start +
          components
            .split(',')
            .map((component) => toLinear(Number(component)).toFixed(6))
            .join(),
      ),
    ],
    { type: file.type },
  );
}

function toLinear(value: number): number {
  return value > 0.04045 ? ((value + 0.055) / 1.055) ** 2.4 : value / 12.92;
}
