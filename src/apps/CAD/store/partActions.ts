import { blobToBase64 } from '@/apps/shared/utils/blobToBase64';

import { type CataloguePart } from '../types/CataloguePart';
import { downloadPart } from '../utils/partsLibrary/libraryClient';
import {
  createCredit,
  createModelCredit,
} from '../utils/partsLibrary/partCredit';
import { importFile, updateDraft } from './actions';
import { useCADStore } from './useCADStore';

/** Adds the files of a model, with the link to its page if there is one. */
export async function addModel(files: File[], link: string): Promise<void> {
  for (const file of files) {
    await importFile(file, createModelCredit(file.name, link));
  }
}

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
