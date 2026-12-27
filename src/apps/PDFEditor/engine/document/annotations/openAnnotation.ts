import { type AnnotationId } from '../../../types/Annotation';
import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { type AnnotationHandle } from '../../core/handles';
import { getPendingChanges } from '../getPendingChanges';

/** The annotation is known by the number of its object. */
export function openAnnotation<Result>(
  { document, pdfium }: Engine,
  pageId: PageId,
  id: AnnotationId,
  callback: (annotation: AnnotationHandle) => Result,
): Result {
  const { handle } = document;
  const index = pdfium.EPDFPage_GetAnnotIndexByObjectNumberRaw(
    handle,
    pageId,
    getPendingChanges(document).splitFields.get(id) ?? id,
  );
  const annotation =
    index >= 0 && pdfium.EPDFPage_GetAnnotRaw(handle, pageId, index);

  if (!annotation) {
    throw new Error('This annotation is not on the page any more.');
  }
  try {
    return callback(annotation);
  } finally {
    pdfium.FPDFPage_CloseAnnot(annotation);
  }
}
