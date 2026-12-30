import { blobToBase64 } from '@/apps/shared/utils/blobToBase64';

import { type CataloguePart } from '../types/CataloguePart';
import { downloadPart } from '../utils/partsLibrary/libraryClient';
import { createCredit } from '../utils/partsLibrary/partCredit';
import { importFile, updateDraft } from './actions';
import { useCADStore } from './useCADStore';

/** Adds a part of the library like an imported file. */
export async function addPart(
  part: CataloguePart,
  signal: AbortSignal,
): Promise<void> {
  await importFile(await downloadPart(part, signal), createCredit(part));
}

/** Gives another size to the part being edited, which keeps the name that the user gave. */
export async function replacePart(
  part: CataloguePart,
  signal: AbortSignal,
): Promise<void> {
  const data = await blobToBase64(await downloadPart(part, signal));
  const feature = useCADStore.getState().draft?.present;

  if (!signal.aborted && feature?.type === 'import' && feature.part) {
    const credit = createCredit(part);

    updateDraft({
      ...feature,
      data,
      name: feature.name === feature.part.name ? credit.name : feature.name,
      part: credit,
    });
  }
}
