import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { type LoadedFile } from '../../core/loadFile';
import { getPendingChanges } from '../getPendingChanges';
import { copyPages } from './copyPages';
import { renameFields } from './renameFields';

/** Adds copies of all the pages of a file at the end of the document in PDFium, and gives their identifiers. */
export function importPages(
  { document, pdfium }: Engine,
  file: LoadedFile,
): PageId[] {
  const { handle } = document;
  const { addedPages } = getPendingChanges(document);
  const firstId = pdfium.FPDF_GetPageCount(handle);
  const pages = Array.from(
    { length: pdfium.FPDF_GetPageCount(file.handle) },
    (_, index) => index,
  );

  document.keepOpen(file);
  renameFields(pdfium, file.handle, pages, handle);
  copyPages(pdfium, file.handle, pages, handle);

  return pages.map((page) => {
    addedPages.add(firstId + page);
    return firstId + page;
  });
}
