import { type AnnotationHandle, type DocumentHandle } from '../../core/handles';
import { type Pdfium } from '../../core/loadPdfium';
import { mapAnnotations } from '../annotations/mapAnnotations';
import { copyDestination } from './copyDestination';
import { readLinkDestination } from './readDestination';

type Page = { document: DocumentHandle; index: number };

/**
 * PDFium copies a page without most of the places its links lead to. The links
 * of the copy are the same ones, in the same order. `getPageNumber` gives the
 * object of the page to lead to, from its index in the source.
 */
export function copyLinks(
  pdfium: Pdfium,
  source: Page,
  copy: Page,
  getPageNumber: (index: number) => number,
): void {
  const getDestination = (
    document: DocumentHandle,
    annotation: AnnotationHandle,
  ) => {
    const link = pdfium.FPDFAnnot_GetLink(annotation);
    return link ? readLinkDestination(pdfium, document, link) : undefined;
  };
  const destinations = new Map(
    mapAnnotations(
      pdfium,
      source.document,
      source.index,
      (annotation, index) => {
        const destination = getDestination(source.document, annotation);
        return destination ? [[index, destination]] : [];
      },
    ),
  );

  mapAnnotations(pdfium, copy.document, copy.index, (annotation, index) => {
    const destination = destinations.get(index);

    if (destination) {
      pdfium.EPDFAnnot_SetAction(
        annotation,
        pdfium.EPDFAction_CreateGoTo(
          copy.document,
          copyDestination(
            pdfium,
            destination.handle,
            copy.document,
            getPageNumber(destination.page),
          ),
        ),
      );
    }
    // Its name can be the one of another place here
    if (destination || getDestination(copy.document, annotation)) {
      pdfium.EPDFAnnot_RemoveDest(annotation);
    }
    return [];
  });
}
