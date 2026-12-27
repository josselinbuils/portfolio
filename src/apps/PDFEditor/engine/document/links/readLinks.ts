import { type PageLink } from '../../../types/Outline';
import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { mapAnnotations } from '../annotations/mapAnnotations';
import { readAnnotationBox } from '../annotations/readAnnotationBox';
import { getPendingChanges } from '../getPendingChanges';
import { readLinkDestination } from './readDestination';
import { readTarget } from './readTarget';

export function readLinks(engine: Engine, pageId: PageId): PageLink[] {
  const { document, pdfium } = engine;
  const { handle } = document;
  const { deletedAnnotations } = getPendingChanges(document);

  return mapAnnotations(pdfium, handle, pageId, (annotation) => {
    if (deletedAnnotations.has(pdfium.EPDFAnnot_GetObjectNumber(annotation))) {
      return [];
    }
    const link = pdfium.FPDFAnnot_GetLink(annotation);
    const target =
      link &&
      readTarget(
        engine,
        readLinkDestination(pdfium, handle, link),
        pdfium.FPDFLink_GetAction(link),
      );

    return target
      ? [{ box: readAnnotationBox(engine, pageId, annotation), target }]
      : [];
  });
}
