import { importSTEP, type Shape3D } from 'replicad';

import { type FileFormat } from '../../types/Feature';
import { meshToSolids } from './meshToSolid/meshToSolids';

export async function importFile(
  format: FileFormat,
  dataUrl: string,
): Promise<Shape3D[]> {
  const blob = await (await fetch(dataUrl)).blob();

  return format === 'step'
    ? (await importSTEP(blob)).solids
    : meshToSolids(await blob.arrayBuffer());
}
