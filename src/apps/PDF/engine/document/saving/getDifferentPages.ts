import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { FileSource } from '../../core/FileSource';
import { LoadedPage } from '../../core/LoadedPage';
import { loadFile } from '../../core/loadFile';
import { type PDFDocument } from '../../core/PDFDocument';
import { getPendingChanges } from '../getPendingChanges';
import { isPageDifferent } from '../isPageDifferent';

const MAX_DURATION_MS = 3000;

/**
 * Reads the file again and compares its pages with what is on screen, those that
 * were changed first, as long as it does not take too much time.
 */
export function getDifferentPages(
  { document, pdfium }: Engine,
  bytes: Uint8Array,
  pageIds: PageId[],
  changedPages = getChangedPages(document),
  isDifferent = isPageDifferent,
): PageId[] {
  const file = loadFile(pdfium, new FileSource(bytes), document.password);

  try {
    if (!file || pdfium.FPDF_GetPageCount(file.handle) !== pageIds.length) {
      throw new Error('This document could not be written in a file.');
    }
    const endTime = performance.now() + MAX_DURATION_MS;

    return pageIds
      .toSorted(
        (a, b) => Number(changedPages.has(b)) - Number(changedPages.has(a)),
      )
      .filter((id) => {
        if (performance.now() > endTime) {
          return false;
        }
        const page = new LoadedPage(pdfium, file.handle, pageIds.indexOf(id));

        try {
          return document.visitPage(id, (shownPage) =>
            isDifferent(pdfium, shownPage, page),
          );
        } finally {
          page.close();
        }
      });
  } finally {
    file?.close();
  }
}

function getChangedPages(document: PDFDocument): Set<PageId> {
  const { addedPages } = getPendingChanges(document);

  return new Set(
    document.state.pages
      .filter(({ id, version }) => version > 0 || addedPages.has(id))
      .map(({ id }) => id),
  );
}
