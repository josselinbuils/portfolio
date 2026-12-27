import { type AnnotationId } from '../../../types/Annotation';
import { type Box } from '../../../types/Geometry';
import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { mapAnnotations } from '../../document/annotations/mapAnnotations';
import { readAnnotationBox } from '../../document/annotations/readAnnotationBox';
import { readForm } from '../../document/forms/readForm';
import { getPendingChanges } from '../../document/getPendingChanges';
import { areTouching } from './areTouching';

export type TouchedAnnotations = {
  ids: Map<PageId, Set<AnnotationId>>;
  /** Whether some of them are other places of a field, that show the same value. */
  isFieldShared: boolean;
};

/** The window of a note, that goes with it. */
const POPUP = 16;

/** The notes, links and fields under some areas, with the answers to them. */
export function findTouchedAnnotations(
  engine: Engine,
  areas: { boxes: Box[]; pageId: PageId }[],
): TouchedAnnotations {
  const ids = new Map(
    areas.map(({ boxes, pageId }) => [
      pageId,
      findInPage(engine, pageId, boxes),
    ]),
  );
  let isFieldShared = false;

  for (const { type, widgets } of readForm(engine)) {
    const isValueTouched =
      (type === 'choice' || type === 'text') &&
      widgets.some(
        ({ number, pageId }) =>
          pageId !== undefined && ids.get(pageId)?.has(number),
      );

    for (const { number, pageId } of isValueTouched ? widgets : []) {
      if (pageId !== undefined && !ids.get(pageId)?.has(number)) {
        ids.set(pageId, new Set(ids.get(pageId)).add(number));
        isFieldShared = true;
      }
    }
  }
  return { ids, isFieldShared };
}

function findInPage(
  engine: Engine,
  pageId: PageId,
  areas: Box[],
): Set<AnnotationId> {
  const { document, pdfium } = engine;
  const { deletedAnnotations } = getPendingChanges(document);
  const annotations = mapAnnotations(
    pdfium,
    document.handle,
    pageId,
    (annotation) => {
      const box = readAnnotationBox(engine, pageId, annotation);
      const parent = pdfium.withMemory((allocator) =>
        pdfium.FPDFAnnot_GetLinkedAnnot(annotation, allocator.utf8('IRT')),
      );
      const parentId = parent && pdfium.EPDFAnnot_GetObjectNumber(parent);

      if (parent) {
        pdfium.FPDFPage_CloseAnnot(parent);
      }
      return pdfium.FPDFAnnot_GetSubtype(annotation) === POPUP
        ? []
        : [
            {
              id: pdfium.EPDFAnnot_GetObjectNumber(annotation),
              isTouched: areas.some((area) => areTouching(area, box)),
              parentId,
            },
          ];
    },
  ).filter(({ id }) => !deletedAnnotations.has(id));
  const ids = new Set(
    annotations.filter(({ isTouched }) => isTouched).map(({ id }) => id),
  );

  // The set grows while it is read, up to the answers to the answers
  for (const touchedId of ids) {
    annotations
      .filter(({ parentId }) => parentId === touchedId)
      .forEach(({ id }) => ids.add(id));
  }
  return ids;
}
