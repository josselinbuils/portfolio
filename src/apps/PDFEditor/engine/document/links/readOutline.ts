import { type OutlineItem } from '../../../types/Outline';
import { type Engine } from '../../core/Engine';
import { type Bookmark, readBookmarks } from './readBookmarks';
import { readTarget } from './readTarget';

/** Without what only leads to pages that are not in the document any more. */
export function readOutline(engine: Engine): OutlineItem[] {
  const { document, pdfium } = engine;
  const pageIds = new Set(document.pageIds);

  const toItems = (bookmarks: Bookmark[]): OutlineItem[] =>
    bookmarks.flatMap((bookmark) => {
      const { action, destination, isOpen, title } = bookmark;
      const children = toItems(bookmark.children);
      const isLost = destination
        ? !pageIds.has(destination.page)
        : bookmark.children.length > 0;

      return isLost && children.length === 0
        ? []
        : [
            {
              children,
              isOpen,
              target: readTarget(engine, destination, action),
              title,
            },
          ];
    });

  return toItems(readBookmarks(pdfium, document.handle));
}
