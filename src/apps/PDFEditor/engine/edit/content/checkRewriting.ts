import { createDocument } from '../../core/createDocument';
import { drawPage } from '../../core/drawPage';
import { type Engine } from '../../core/Engine';
import { type DocumentHandle } from '../../core/handles';
import { LoadedPage } from '../../core/LoadedPage';
import { type Pdfium } from '../../core/loadPdfium';
import { comparePictures } from './comparePictures';
import { mergeStreams } from './pageObjects';

/** Part of the pixels that can change, as the numbers are rounded. */
const MAX_CHANGED_PART = 0.00002;
/** In pixels per point. */
const SCALE = 1;

const checkedPages = new WeakMap<LoadedPage, boolean>();

/**
 * Changing an object makes PDFium write the whole content of the page again:
 * the page is refused if this alone changes its look. It is tried on a copy.
 */
export function checkRewriting(engine: Engine, page: LoadedPage): void {
  const isFaithful =
    checkedPages.get(page) ??
    isRewritingFaithful(engine.pdfium, engine.document.handle, page.id);

  checkedPages.set(page, isFaithful);

  if (!isFaithful) {
    throw new Error(
      'This page cannot be changed without altering the rest of its content.',
    );
  }
}

/** Number of pixels that change when the content of a page is written again. */
export function countRewritingDifferences(
  pdfium: Pdfium,
  source: DocumentHandle,
  pageId: number,
): { changed: number; total: number } {
  const { close, handle: copy } = createDocument(pdfium);

  try {
    pdfium.withMemory((allocator) =>
      pdfium.FPDF_ImportPagesByIndex(
        copy,
        source,
        allocator.ints([pageId]),
        1,
        0,
      ),
    );
    const draw = (change?: (page: LoadedPage) => void) => {
      const page = new LoadedPage(pdfium, copy, 0);

      try {
        const picture = drawPage(pdfium, page, SCALE);
        change?.(page);
        return picture;
      } finally {
        page.close();
      }
    };
    const before = draw((page) => {
      mergeStreams(pdfium, page);
      pdfium.FPDFPage_GenerateContent(page.handle);
    });

    return {
      changed: comparePictures(before, draw()),
      total: before.width * before.height,
    };
  } finally {
    close();
  }
}

function isRewritingFaithful(
  pdfium: Pdfium,
  source: DocumentHandle,
  pageId: number,
): boolean {
  const { changed, total } = countRewritingDifferences(pdfium, source, pageId);

  return changed <= total * MAX_CHANGED_PART;
}
