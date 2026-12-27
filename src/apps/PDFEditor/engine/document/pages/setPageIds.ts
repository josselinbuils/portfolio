import { type PageId } from '../../../types/Page';
import { type PDFDocument } from '../../core/PDFDocument';

/** As one step that can be undone, with what else it takes to do and to undo it. */
export function setPageIds(
  document: PDFDocument,
  pageIds: PageId[],
  change?: { redo: () => void; undo: () => void },
): void {
  const { pageIds: previousPageIds } = document;

  document.journal.apply({
    pages: [],
    redo: () => {
      change?.redo();
      document.pageIds = pageIds;
    },
    undo: () => {
      change?.undo();
      document.pageIds = previousPageIds;
    },
  });
}
