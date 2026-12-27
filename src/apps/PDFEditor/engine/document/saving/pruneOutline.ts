import { MAX_BOOKMARK_DEPTH } from '../links/readBookmarks';
import { type ObjectFile } from './ObjectFile';
import { type PDFDictionary, PDFReference } from './parsePDFValue';

/**
 * Removes the bookmarks of removed pages. One that has others left under it
 * stays as their title, without its target.
 */
export function pruneOutline(
  file: ObjectFile,
  outline: PDFDictionary,
  removedBookmarks: Set<number>,
): void {
  const visitedBookmarks = new Set<PDFDictionary>();

  const getChildren = (parent: PDFDictionary) => {
    const children: PDFReference[] = [];
    let reference = parent.get('First');

    while (reference instanceof PDFReference) {
      const bookmark = file.getDictionary(reference);

      if (!bookmark || visitedBookmarks.has(bookmark)) {
        break;
      }
      visitedBookmarks.add(bookmark);
      children.push(reference);
      reference = bookmark.get('Next');
    }
    return children;
  };

  /** Gives the number of bookmarks that are shown when it is open. */
  const prune = (parent: PDFDictionary, depth: number): number => {
    let openCount = 0;
    const bookmarks = depth < MAX_BOOKMARK_DEPTH ? getChildren(parent) : [];
    const children = bookmarks.filter((reference) => {
      const bookmark = file.getDictionary(reference) as PDFDictionary;
      const hadChildren = bookmark.has('First');
      const count = prune(bookmark, depth + 1);
      const isRemoved = removedBookmarks.has(reference.number);
      const hasTarget =
        !isRemoved && (bookmark.has('Dest') || bookmark.has('A'));

      if (
        !bookmark.has('First') &&
        (isRemoved || (hadChildren && !hasTarget))
      ) {
        file.remove(reference.number);
        return false;
      }
      if (isRemoved) {
        bookmark.delete('A');
        bookmark.delete('Dest');
      }
      openCount += Number(bookmark.get('Count') ?? 0) > 0 ? 1 + count : 1;
      return true;
    });
    const isOpen = Number(parent.get('Count') ?? 0) >= 0;

    if (children.length === 0) {
      ['First', 'Last', 'Count'].forEach((key) => parent.delete(key));
      return 0;
    }
    parent
      .set('First', children[0])
      .set('Last', children[children.length - 1])
      .set('Count', String(isOpen ? openCount : -openCount));

    children.forEach((reference, index) => {
      const bookmark = file.getDictionary(reference) as PDFDictionary;

      bookmark.delete('Next');
      bookmark.delete('Prev');

      if (index > 0) {
        bookmark.set('Prev', children[index - 1]);
      }
      if (index < children.length - 1) {
        bookmark.set('Next', children[index + 1]);
      }
    });
    return openCount;
  };

  prune(outline, 0);
}
