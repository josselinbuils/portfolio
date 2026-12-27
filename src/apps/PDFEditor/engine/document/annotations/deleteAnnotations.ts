import { type AnnotationId } from '../../../types/Annotation';
import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { getPendingChanges } from '../getPendingChanges';
import { FLAG_HIDDEN } from './flags';
import { mapAnnotations } from './mapAnnotations';
import { openAnnotation } from './openAnnotation';
import { isLocked } from './readAnnotations';
import { setAnnotationsDeleted } from './setAnnotationsDeleted';

/** With the answers to them, that other apps write as notes. */
export function deleteAnnotations(
  engine: Engine,
  pageId: PageId,
  ids: AnnotationId[],
): void {
  const { document, pdfium } = engine;

  for (const id of ids) {
    openAnnotation(engine, pageId, id, (annotation) => {
      if (isLocked(pdfium, annotation)) {
        throw new Error('This annotation is locked by its author.');
      }
    });
  }
  const allIds = new Set(ids);

  // An answer comes after what it answers to
  mapAnnotations(pdfium, document.handle, pageId, (annotation) => {
    const parent = pdfium.withMemory((allocator) =>
      pdfium.FPDFAnnot_GetLinkedAnnot(annotation, allocator.utf8('IRT')),
    );

    if (parent) {
      if (
        allIds.has(pdfium.EPDFAnnot_GetObjectNumber(parent)) &&
        !(pdfium.FPDFAnnot_GetFlags(annotation) & FLAG_HIDDEN)
      ) {
        allIds.add(pdfium.EPDFAnnot_GetObjectNumber(annotation));
      }
      pdfium.FPDFPage_CloseAnnot(parent);
    }
    return [];
  });
  const { deletedAnnotations } = getPendingChanges(document);
  const deletedIds = [...allIds].filter((id) => !deletedAnnotations.has(id));

  if (deletedIds.length > 0) {
    document.journal.apply({
      pages: [pageId],
      redo: () => setAnnotationsDeleted(engine, pageId, deletedIds, true),
      undo: () => setAnnotationsDeleted(engine, pageId, deletedIds, false),
    });
  }
}
