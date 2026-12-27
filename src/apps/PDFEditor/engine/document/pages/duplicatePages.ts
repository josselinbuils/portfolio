import { type PageId } from '../../../types/Page';
import { createDocument } from '../../core/createDocument';
import { type Engine } from '../../core/Engine';
import { mapAnnotations } from '../annotations/mapAnnotations';
import { getPendingChanges } from '../getPendingChanges';
import { copyLinks } from '../links/copyLinks';
import { checkCopies } from './checkCopies';
import { copyPages } from './copyPages';
import { importPages } from './importPages';
import { setPageIds } from './setPageIds';

export function duplicatePages(engine: Engine, ids: PageId[]): void {
  const { document, pdfium } = engine;
  const { handle, pageIds } = document;
  const { copiedPages, deletedAnnotations } = getPendingChanges(document);
  const originals = pageIds.filter((id) => ids.includes(id));

  if (originals.length === 0) {
    return;
  }
  document
    .getEditedPages()
    .filter(({ id }) => originals.includes(id))
    .forEach((page) => pdfium.FPDFPage_GenerateContent(page.handle));

  // PDFium does not copy a page inside its own document
  const file = createDocument(pdfium);
  copyPages(pdfium, handle, originals, file.handle);
  const copies = importPages(engine, file);

  checkCopies(engine, handle, originals, copies);

  originals.forEach((original, index) => {
    const copy = copies[index];
    const areDeleted = mapAnnotations(
      pdfium,
      handle,
      original,
      (annotation) => [
        deletedAnnotations.has(pdfium.EPDFAnnot_GetObjectNumber(annotation)),
      ],
    );

    copiedPages.set(copy, original);
    copyLinks(
      pdfium,
      { document: handle, index: original },
      { document: handle, index: copy },
      (page) => pdfium.EPDFDoc_GetPageObjectNumberByIndex(handle, page),
    );
    mapAnnotations(pdfium, handle, copy, (annotation, annotationIndex) => {
      if (areDeleted[annotationIndex]) {
        deletedAnnotations.add(pdfium.EPDFAnnot_GetObjectNumber(annotation));
      }
      return [];
    });
  });
  setPageIds(
    document,
    pageIds.toSpliced(
      pageIds.indexOf(originals.at(-1) as PageId) + 1,
      0,
      ...copies,
    ),
  );
}
