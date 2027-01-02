import { type FileFormat } from '../../types/Feature';
import { readImportedData } from '../../utils/importedData';
import { readBinarySolid, writeBinarySolid } from './binarySolid';
import { BrowserStore } from './BrowserStore';
import { type ImportedSolid } from './ImportedSolid';
import { meshToSolids } from './meshToSolid/meshToSolids';
import { importStep } from './step/importStep';
import { read3MF } from './threeMF/read3MF';

/** To change when the conversion does. */
const CONVERSION_VERSION = '3';
/** The files that are converted faster are not worth the room. */
const SLOW_CONVERSION_MS = 200;

type SavedSolid = Omit<ImportedSolid, 'solid'> & { data: Uint8Array };

const savedSolids = new BrowserStore<SavedSolid[]>(
  'cad-editor-solids',
  CONVERSION_VERSION,
);

export async function importFile(
  format: FileFormat,
  dataUrl: string,
): Promise<ImportedSolid[]> {
  const data = await readImportedData(dataUrl);
  const items = await savedSolids.get(data);

  if (items) {
    return items.map((item) => ({
      look: item.look,
      name: item.name,
      solid: readBinarySolid(item.data),
    }));
  }
  const start = performance.now();
  const solids = await convertFile(format, data);

  if (performance.now() - start > SLOW_CONVERSION_MS) {
    void savedSolids.add(
      data,
      solids.map(({ look, name, solid }) => ({
        data: writeBinarySolid(solid),
        look,
        name,
      })),
    );
  }
  return solids;
}

async function convertFile(
  format: FileFormat,
  data: ArrayBuffer,
): Promise<ImportedSolid[]> {
  switch (format) {
    case '3mf':
      return (await read3MF(data)).flatMap(({ coordinates, look, name }) =>
        meshToSolids(coordinates).map((solid) => ({ look, name, solid })),
      );
    case 'step':
      return importStep(data);
    case 'stl':
      return meshToSolids(data).map((solid) => ({ solid }));
  }
}
