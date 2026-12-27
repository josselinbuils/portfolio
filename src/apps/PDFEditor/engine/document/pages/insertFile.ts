import { type OpenResult } from '../../../types/Document';
import { type Engine } from '../../core/Engine';
import { FileSource } from '../../core/FileSource';
import { type DocumentHandle } from '../../core/handles';
import { loadFile } from '../../core/loadFile';
import { readPermissions } from '../../core/readPermissions';
import { drawFields } from '../forms/drawFields';
import { addFallbackFont } from '../forms/fallbackFont';
import { withForm } from '../forms/withForm';
import { getPendingChanges } from '../getPendingChanges';
import { copyLinks } from '../links/copyLinks';
import { copyOutline } from '../links/copyOutline';
import { checkCopies } from './checkCopies';
import { importPages } from './importPages';
import { setPageIds } from './setPageIds';

export async function insertFile(
  engine: Engine,
  content: Blob | Uint8Array,
  index: number,
  password?: string,
): Promise<OpenResult['type']> {
  const { document, pdfium } = engine;
  // Read as long as the document is open, whatever happens to the file
  const source = new FileSource(content);
  await source.keepInMemory();
  const file = loadFile(pdfium, source, password);

  if (!file) {
    return 'locked';
  }
  if (!readPermissions(pdfium, file.handle).canCopy) {
    file.close();
    throw new Error(
      'The author of this file does not allow its pages to be copied.',
    );
  }
  const changes = getPendingChanges(document);
  const areFieldsRedrawn = ({ handle }: { handle: DocumentHandle }) =>
    withForm(pdfium, handle, pdfium.EPDFForm_GetNeedAppearances) === 1;
  // Otherwise the viewers would also draw the fields of the document again
  const areFieldsToDraw =
    areFieldsRedrawn(file) &&
    (changes.areFieldsDrawn || !areFieldsRedrawn(document));

  if (areFieldsToDraw) {
    await addFallbackFont(pdfium);
  }
  const ids = importPages(engine, file);
  const getPageNumber = (page: number) =>
    pdfium.EPDFDoc_GetPageObjectNumberByIndex(document.handle, ids[page]);

  checkCopies(engine, file.handle, [...ids.keys()], ids);
  ids.forEach((id, page) =>
    copyLinks(
      pdfium,
      { document: file.handle, index: page },
      { document: document.handle, index: id },
      getPageNumber,
    ),
  );
  setPageIds(
    document,
    document.pageIds.toSpliced(index, 0, ...ids),
    copyOutline(engine, file.handle, index, getPageNumber),
  );

  if (areFieldsToDraw) {
    changes.areFieldsDrawn = drawFields(engine, ids);
  }
  return 'open';
}
