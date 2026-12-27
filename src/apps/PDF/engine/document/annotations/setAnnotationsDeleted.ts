import { type AnnotationId } from '../../../types/Annotation';
import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { getPendingChanges } from '../getPendingChanges';
import { FLAG_HIDDEN } from './flags';
import { openAnnotation } from './openAnnotation';

/** PDFium cannot put back an annotation: it is only hidden until the document is saved. */
export function setAnnotationsDeleted(
  engine: Engine,
  pageId: PageId,
  ids: AnnotationId[],
  areDeleted: boolean,
): void {
  const { document, pdfium } = engine;
  const { deletedAnnotations } = getPendingChanges(document);

  for (const id of ids) {
    openAnnotation(engine, pageId, id, (annotation) => {
      const flags = pdfium.FPDFAnnot_GetFlags(annotation);

      pdfium.FPDFAnnot_SetFlags(
        annotation,
        areDeleted ? flags | FLAG_HIDDEN : flags & ~FLAG_HIDDEN,
      );
      deletedAnnotations[areDeleted ? 'add' : 'delete'](
        pdfium.EPDFAnnot_GetObjectNumber(annotation),
      );
    });
  }
}
