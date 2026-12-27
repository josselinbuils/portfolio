import {
  type Annotation,
  type AnnotationType,
} from '../../../types/Annotation';
import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { type AnnotationHandle } from '../../core/handles';
import { type Pdfium } from '../../core/loadPdfium';
import { getPendingChanges } from '../getPendingChanges';
import {
  readAnnotationProperties,
  readAnnotationText,
} from './annotationProperties';
import {
  FLAG_HIDDEN,
  FLAG_LOCKED,
  FLAG_NO_VIEW,
  FLAG_READ_ONLY,
} from './flags';
import { mapAnnotations } from './mapAnnotations';
import { readAnnotationBox } from './readAnnotationBox';
import { isListed, SUBTYPE_LINE, SUBTYPE_STAMP, SUBTYPES } from './subtypes';

/** What tells a signature drawn in the app from the other stamps. */
export const SIGNATURE_SUBJECT = 'Signature';

const DEFAULT_COLOR = '#000000';

export function getAnnotationType(
  pdfium: Pdfium,
  annotation: AnnotationHandle,
): AnnotationType {
  const subtype = pdfium.FPDFAnnot_GetSubtype(annotation);

  if (subtype === SUBTYPE_LINE) {
    const hasEnding = pdfium.withMemory((allocator) => {
      const endings = allocator.empty(8);
      pdfium.EPDFAnnot_GetLineEndings(annotation, endings, endings + 4);
      return pdfium.readInts(endings, 2).some((ending) => ending > 0);
    });
    return hasEnding ? 'arrow' : 'line';
  }
  if (subtype === SUBTYPE_STAMP) {
    return readAnnotationText(pdfium, annotation, 'Subj') === SIGNATURE_SUBJECT
      ? 'signature'
      : 'other';
  }
  return (
    (Object.keys(SUBTYPES) as (keyof typeof SUBTYPES)[]).find(
      (type) => SUBTYPES[type] === subtype,
    ) ?? 'other'
  );
}

export function isLocked(pdfium: Pdfium, annotation: AnnotationHandle) {
  const flags = pdfium.FPDFAnnot_GetFlags(annotation);
  return (flags & (FLAG_LOCKED | FLAG_READ_ONLY)) !== 0;
}

export function readAnnotations(engine: Engine, pageId: PageId): Annotation[] {
  const { document, pdfium } = engine;
  const { deletedAnnotations } = getPendingChanges(document);

  return mapAnnotations(pdfium, document.handle, pageId, (annotation) => {
    const id = pdfium.EPDFAnnot_GetObjectNumber(annotation);
    const flags = pdfium.FPDFAnnot_GetFlags(annotation);

    if (
      !isListed(pdfium.FPDFAnnot_GetSubtype(annotation)) ||
      deletedAnnotations.has(id) ||
      flags & (FLAG_HIDDEN | FLAG_NO_VIEW)
    ) {
      return [];
    }
    const { color, fillColor, lineWidth, opacity, text } =
      readAnnotationProperties(pdfium, annotation);

    return [
      {
        author: readAnnotationText(pdfium, annotation, 'T'),
        box: readAnnotationBox(engine, pageId, annotation),
        color: color ?? DEFAULT_COLOR,
        fillColor,
        id,
        isLocked: isLocked(pdfium, annotation),
        lineWidth,
        opacity,
        pageId,
        text,
        type: getAnnotationType(pdfium, annotation),
      },
    ];
  });
}
