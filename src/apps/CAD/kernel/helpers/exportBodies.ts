import {
  cast,
  compoundShapes,
  exportSTEP,
  type Shape3D,
  Transformation,
} from 'replicad';

import { MATERIALS } from '../../constants';
import {
  type BodyLook,
  type FileFormat,
  type Point3,
} from '../../types/Feature';
import { add, getPlaneAxes } from '../../utils/plane';
import { meshFaces } from './meshFaces';
import { getBed } from './printCheck/getBed';
import { write3MF } from './threeMF/write3MF';

export type ExportedBody = Required<BodyLook> & {
  /** Side that is printed on the bed. The body stays as it is when no body has one. */
  down?: Point3;
  name: string;
};

type ExportedShape = ExportedBody & { shape: Shape3D };

/** Between the bodies on the bed, in millimetres. */
const GAP = 10;

/** Of the meshes, in millimetres and radians. */
const MESH_OPTIONS = { angularTolerance: 0.1, tolerance: 0.01 };

export async function exportBodies(
  format: FileFormat,
  allBodies: ExportedShape[],
): Promise<Blob> {
  const isPrinted =
    format !== 'step' && allBodies.some(({ down }) => down !== undefined);
  const bodies = isPrinted ? layOnBed(allBodies) : allBodies;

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

/** Side by side, the first one in the middle. */
function layOnBed(bodies: ExportedShape[]): ExportedShape[] {
  let right = 0;

  return bodies.map(({ down = [0, 0, -1], shape, ...body }, index) => {
    const { bed, size } = getBed(
      meshFaces(shape, MESH_OPTIONS).mesh.vertices,
      down,
    );
    const { x } = getPlaneAxes(bed);
    const position = index === 0 ? 0 : right + GAP + size[0] / 2;
    const transformation = new Transformation().coordSystemChange('reference', {
      origin: add(bed.origin, x, -position),
      xDir: x,
      zDir: bed.normal,
    });
    const laidShape = cast(transformation.transform(shape.wrapped));
    transformation.delete();
    right = position + size[0] / 2;

    return { ...body, shape: laidShape as Shape3D };
  });
}

function toLinear(value: number): number {
  return value > 0.04045 ? ((value + 0.055) / 1.055) ** 2.4 : value / 12.92;
}
