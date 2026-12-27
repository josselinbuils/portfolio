import { type Engine } from '../../core/Engine';
import { type DocumentHandle } from '../../core/handles';
import { copyDestination } from './copyDestination';
import { type Bookmark, readBookmarks } from './readBookmarks';
import { type Destination } from './readDestination';

/**
 * Puts the bookmarks of a file whose pages are added with those of the
 * document, before the ones of the pages that come next. `getPageNumber` gives
 * the object of an added page from its index in its file.
 */
export function copyOutline(
  { document, pdfium }: Engine,
  source: DocumentHandle,
  index: number,
  getPageNumber: (page: number) => number,
): { redo: () => void; undo: () => void } {
  const { handle, pageIds } = document;
  const bookmarks = readBookmarks(pdfium, source).filter(getFirstDestination);
  let copies: number[] = [];

  const addBookmarks = (
    items: Bookmark[],
    parent: number,
    previous: number,
  ): number[] => {
    let last = previous;

    return items.map(({ children, destination, isOpen, title }) => {
      const number = pdfium.withMemory((allocator) =>
        pdfium.EPDFOutline_CreateItem(
          handle,
          0,
          parent,
          last,
          allocator.utf16(title),
        ),
      );

      if (destination) {
        pdfium.EPDFOutline_SetAction(
          handle,
          number,
          pdfium.EPDFAction_CreateGoTo(
            handle,
            copyDestination(
              pdfium,
              destination.handle,
              handle,
              getPageNumber(destination.page),
            ),
          ),
        );
      }
      addBookmarks(children, number, 0);

      if (isOpen) {
        pdfium.EPDFOutline_SetOpen(handle, number, 1);
      }
      last = number;
      return number;
    });
  };

  return {
    redo: () => {
      const previousBookmark = readBookmarks(pdfium, handle).findLast(
        (bookmark) => {
          const destination = getFirstDestination(bookmark);
          return destination && pageIds.indexOf(destination.page) < index;
        },
      );
      copies = addBookmarks(bookmarks, 0, previousBookmark?.number ?? 0);
    },
    undo: () => {
      copies.forEach((number) => pdfium.EPDFOutline_DeleteItem(handle, number));
    },
  };
}

function getFirstDestination(bookmark: Bookmark): Destination | undefined {
  return (
    bookmark.destination ??
    bookmark.children
      .values()
      .map(getFirstDestination)
      .find((destination) => destination !== undefined)
  );
}
