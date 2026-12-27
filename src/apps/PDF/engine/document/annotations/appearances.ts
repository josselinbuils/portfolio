import { type Engine } from '../../core/Engine';
import { type AnnotationHandle } from '../../core/handles';
import { getPendingChanges } from '../getPendingChanges';

/** Tells whether an annotation or a field looks as in the file. */
export function hasOriginalAppearance(
  { document, pdfium }: Engine,
  annotation: AnnotationHandle,
): boolean {
  return (
    getPendingChanges(document).appearances.get(
      pdfium.EPDFAnnot_GetObjectNumber(annotation),
    )?.isOriginal ?? true
  );
}

/** To call before an annotation or a field is drawn, for `restoreAppearance`. */
export function keepAppearance(
  engine: Engine,
  annotation: AnnotationHandle,
): void {
  const { document, pdfium } = engine;
  const { appearances } = getPendingChanges(document);
  const id = pdfium.EPDFAnnot_GetObjectNumber(annotation);
  const isKept = appearances.has(id);
  // Nothing when it is damaged, hence not shown
  const original = isKept
    ? appearances.get(id)?.original
    : pdfium.EPDFAnnot_ExportAppearance(annotation, 0, 0) || undefined;

  if (original && !isKept) {
    document.keepOpen({ close: () => pdfium.FPDF_CloseDocument(original) });
  }
  appearances.set(id, {
    insets: isKept
      ? appearances.get(id)?.insets
      : readInsets(engine, annotation),
    isOriginal: false,
    original,
  });
}

/** Between the rectangle of an annotation and the shape in it: PDFium forgets those of the file once it has drawn the shape. */
export function readInsets(
  { document, pdfium }: Engine,
  annotation: AnnotationHandle,
): number[] | undefined {
  const appearance = getPendingChanges(document).appearances.get(
    pdfium.EPDFAnnot_GetObjectNumber(annotation),
  );

  if (appearance?.isOriginal) {
    return appearance.insets;
  }
  return pdfium.withMemory((allocator) => {
    const insets = allocator.empty(16);

    return pdfium.EPDFAnnot_GetRectangleDifferences(
      annotation,
      insets,
      insets + 4,
      insets + 8,
      insets + 12,
    )
      ? pdfium.readFloats(insets, 4)
      : undefined;
  });
}

/** Puts back what the file draws. */
export function restoreAppearance(
  { document, pdfium }: Engine,
  annotation: AnnotationHandle,
): void {
  const { appearances } = getPendingChanges(document);
  const id = pdfium.EPDFAnnot_GetObjectNumber(annotation);
  const { insets, original } = appearances.get(id) ?? {};

  if (original) {
    pdfium.EPDFAnnot_SetAppearanceFromPage(annotation, original, 0);
  } else {
    pdfium.withMemory((allocator) =>
      pdfium.EPDFAnnot_RemoveKey(annotation, allocator.utf8('AP')),
    );
  }
  appearances.set(id, { insets, isOriginal: true, original });
}
