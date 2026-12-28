import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { mapAnnotations } from '../annotations/mapAnnotations';
import { getPendingChanges } from '../getPendingChanges';
import { getMovedPlace } from '../links/movedPlaces';
import { type Bookmark, readBookmarks } from '../links/readBookmarks';
import { readLinkDestination } from '../links/readDestination';
import { type FileChanges } from './changeFile';

/** What is left to do in the file that PDFium writes, whose objects keep their numbers. Nothing for most documents. */
export function getFileChanges(
  engine: Engine,
  pageIds: PageId[],
  isPart: boolean,
): FileChanges | undefined {
  const { document, pdfium } = engine;
  const {
    addedPages,
    areFieldsDrawn,
    copiedPages,
    deletedAnnotations,
    fieldChangeCount,
    moves,
  } = getPendingChanges(document);
  const pageCount = pdfium.FPDF_GetPageCount(document.handle);
  const removedPages = new Set(Array.from({ length: pageCount }).keys());
  pageIds.forEach((id) => removedPages.delete(id));

  const arePagesChanged =
    pageIds.length !== pageCount ||
    pageIds.some((id, index) => id !== index || addedPages.has(id));
  const isFormChanged = arePagesChanged || fieldChangeCount > 0;
  const getNumber = (id: PageId) => {
    const number = pdfium.EPDFDoc_GetPageObjectNumberByIndex(
      document.handle,
      id,
    );

    if (!number) {
      throw new Error('The pages of this file cannot be changed.');
    }
    return number;
  };

  if (
    !isFormChanged &&
    !isPart &&
    deletedAnnotations.size === 0 &&
    moves.size === 0
  ) {
    return undefined;
  }
  return {
    addedPages: pageIds.filter((id) => addedPages.has(id)).map(getNumber),
    areFieldsDrawn,
    arePagesChanged,
    copiedPages: [...copiedPages]
      .filter(([copy]) => pageIds.includes(copy))
      .map(([copy, original]) => [getNumber(copy), getNumber(original)]),
    deadLinks:
      removedPages.size > 0 ? getLinksTo(engine, removedPages, pageIds) : [],
    isFormChanged,
    isPart,
    moves: new Map(
      [...moves.keys()].map((id) => [
        getNumber(id),
        (place) => getMovedPlace(document, id, place),
      ]),
    ),
    pages: pageIds.map(getNumber),
    removedAnnotations: deletedAnnotations,
    removedBookmarks: new Set(
      removedPages.size > 0
        ? getBookmarksTo(
            readBookmarks(pdfium, document.handle),
            removedPages,
            isPart,
          )
        : [],
    ),
    removedPages: new Set([...removedPages].map(getNumber)),
  };
}

/** With `isPart`, also those that lead nowhere, as nothing tells which pages they are about. */
function getBookmarksTo(
  bookmarks: Bookmark[],
  pages: Set<PageId>,
  isPart: boolean,
): number[] {
  return bookmarks.flatMap(({ action, children, destination, number }) => {
    const isRemoved = destination
      ? pages.has(destination.page)
      : isPart && !action && children.length === 0;

    return [
      ...(isRemoved ? [number] : []),
      ...getBookmarksTo(children, pages, isPart),
    ];
  });
}

function getLinksTo(
  { document: { handle }, pdfium }: Engine,
  targets: Set<PageId>,
  pageIds: PageId[],
): number[] {
  return pageIds.flatMap((id) =>
    mapAnnotations(pdfium, handle, id, (annotation) => {
      const link = pdfium.FPDFAnnot_GetLink(annotation);
      const destination = link && readLinkDestination(pdfium, handle, link);

      return destination && targets.has(destination.page)
        ? [pdfium.EPDFAnnot_GetObjectNumber(annotation)]
        : [];
    }),
  );
}
