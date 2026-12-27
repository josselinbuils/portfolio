import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { type DocumentHandle } from '../../core/handles';
import { LoadedPage } from '../../core/LoadedPage';
import { isPageDifferent } from '../isPageDifferent';

const MAX_DURATION_MS = 3000;

/**
 * PDFium copies a page without what the whole document says of it, such as the
 * layers to hide: refuses the copies that look different, as long as it does
 * not take too much time.
 */
export function checkCopies(
  { document, pdfium }: Engine,
  source: DocumentHandle,
  pages: number[],
  copies: PageId[],
): void {
  const endTime = performance.now() + MAX_DURATION_MS;

  for (const [index, copy] of copies.entries()) {
    if (performance.now() > endTime) {
      return;
    }
    const page = new LoadedPage(pdfium, source, pages[index]);

    try {
      if (
        document.visitPage(copy, (copiedPage) =>
          isPageDifferent(pdfium, page, copiedPage),
        )
      ) {
        throw new Error(
          'These pages cannot be copied without looking different.',
        );
      }
    } finally {
      page.close();
    }
  }
}
