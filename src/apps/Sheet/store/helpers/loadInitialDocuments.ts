import { createFile } from '../../file/createFile';
import { type SheetDocument } from '../useSheetStore';
import { createDocument } from './createDocument';
import sampleUrl from './sample.xlsx?url';
import { loadStoredDocuments } from './storedDocuments';

type InitialDocument = { document: SheetDocument; isSaved: boolean };

/** The one of the last visit after the other ones that were not saved, or the sample. */
export async function loadInitialDocuments(): Promise<InitialDocument[]> {
  const documents = await loadStoredDocuments();

  return documents.length > 0 ? documents : [await loadSample()];
}

async function loadSample(): Promise<InitialDocument> {
  try {
    const response = await fetch(sampleUrl);

    return {
      document: await createDocument(
        new Uint8Array(await response.arrayBuffer()),
        'Trip to Lisbon.xlsx',
      ),
      isSaved: true,
    };
  } catch {
    const file = await createFile();

    return {
      document: { file, name: 'Untitled.xlsx', workbook: file.workbook },
      isSaved: true,
    };
  }
}
