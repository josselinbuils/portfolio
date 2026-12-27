import { type AnnotationHandle, type DocumentHandle } from '../../core/handles';
import { type Pdfium } from '../../core/loadPdfium';

/** Goes through the annotations of a page, its links and form fields included, without reading its content. */
export function mapAnnotations<Result>(
  pdfium: Pdfium,
  document: DocumentHandle,
  page: number,
  callback: (annotation: AnnotationHandle, index: number) => Result[],
): Result[] {
  // They are known by the number of their object, that some do not have
  pdfium.EPDFPage_PromoteInlineAnnotsRaw(document, page);

  return Array.from(
    { length: pdfium.EPDFPage_GetAnnotCountRaw(document, page) },
    (_, index) => {
      const annotation = pdfium.EPDFPage_GetAnnotRaw(document, page, index);

      if (!annotation) {
        return [];
      }
      try {
        return callback(annotation, index);
      } finally {
        pdfium.FPDFPage_CloseAnnot(annotation);
      }
    },
  ).flat();
}
