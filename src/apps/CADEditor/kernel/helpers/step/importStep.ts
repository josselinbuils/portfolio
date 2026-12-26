import { cast, getOC, localGC, type Solid } from 'replicad';

import { type ImportedSolid } from '../ImportedSolid';
import { readStepLabels } from './readStepLabels';

const FILE_NAME = 'import.step';

/** Like the import of replicad, with the names and the colors of the solids. */
export async function importStep(file: Blob): Promise<ImportedSolid[]> {
  const { FS, IFSelect_ReturnStatus, STEPControl_Reader } = getOC();
  const data = new Uint8Array(await file.arrayBuffer());
  const [register, clean] = localGC();

  try {
    const reader = register(new STEPControl_Reader());
    FS.writeFile(`/${FILE_NAME}`, data);
    const status = reader.ReadFile(FILE_NAME);
    FS.unlink(`/${FILE_NAME}`);

    if (status !== IFSelect_ReturnStatus.IFSelect_RetDone) {
      throw new Error(`This STEP file could not be read: ${status}`);
    }
    reader.TransferRoots();
    const { solids } = cast(register(reader.OneShape()));
    const model = register(reader.StepModel());

    // Each entity gives again the shape that it was converted to
    const origins = readStepLabels(new TextDecoder().decode(data)).flatMap(
      ({ id, position, ...label }) => {
        if (position > model.NbEntities()) {
          return [];
        }
        const entity = register(model.Value(position));
        const shapeCount = reader.NbShapes();

        return model.IdentLabel(entity) === id &&
          reader.TransferEntity(entity) &&
          reader.NbShapes() > shapeCount
          ? [{ label, shape: register(reader.Shape(reader.NbShapes())) }]
          : [];
      },
    );

    return solids.map((solid: Solid) => ({
      // The same solid can be at several places in an assembly
      ...origins.find(({ shape }) => shape.IsPartner(solid.wrapped))?.label,
      solid,
    }));
  } finally {
    clean();
  }
}
