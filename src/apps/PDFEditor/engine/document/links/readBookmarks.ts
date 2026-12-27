import {
  type ActionHandle,
  type BookmarkHandle,
  type DocumentHandle,
} from '../../core/handles';
import { type Pdfium } from '../../core/loadPdfium';
import { type Destination, readDestination } from './readDestination';

export type Bookmark = {
  action: ActionHandle;
  children: Bookmark[];
  destination?: Destination;
  isOpen: boolean;
  /** The number of its object. */
  number: number;
  title: string;
};

/** Of the bookmarks inside one another. What is deeper is left out. */
export const MAX_BOOKMARK_DEPTH = 100;

/** The outline of a document of PDFium, with its first level. */
export function readBookmarks(
  pdfium: Pdfium,
  document: DocumentHandle,
): Bookmark[] {
  // A damaged file can have loops
  const visitedBookmarks = new Set<BookmarkHandle>();

  const readChildren = (
    parent: BookmarkHandle | 0,
    depth: number,
  ): Bookmark[] => {
    const bookmarks: Bookmark[] = [];
    let handle = pdfium.FPDFBookmark_GetFirstChild(document, parent);

    while (
      depth < MAX_BOOKMARK_DEPTH &&
      handle &&
      !visitedBookmarks.has(handle)
    ) {
      const bookmark = handle;
      const action = pdfium.FPDFBookmark_GetAction(bookmark);
      visitedBookmarks.add(bookmark);

      bookmarks.push({
        action,
        children: readChildren(bookmark, depth + 1),
        destination: readDestination(
          pdfium,
          document,
          pdfium.FPDFBookmark_GetDest(document, bookmark),
          action,
        ),
        isOpen: pdfium.FPDFBookmark_GetCount(bookmark) > 0,
        number: pdfium.EPDFOutline_GetObjectNumber(bookmark),
        title: pdfium.readText('utf-16le', (buffer, size) =>
          pdfium.FPDFBookmark_GetTitle(bookmark, buffer, size),
        ),
      });
      handle = pdfium.FPDFBookmark_GetNextSibling(document, bookmark);
    }
    return bookmarks;
  };

  return readChildren(0, 0);
}
