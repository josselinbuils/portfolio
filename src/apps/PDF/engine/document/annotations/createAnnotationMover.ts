import { type AnnotationId } from '../../../types/Annotation';
import { type Point } from '../../../types/Geometry';
import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import {
  type AnnotationProperties,
  readAnnotationProperties,
} from './annotationProperties';
import { hasOriginalAppearance } from './appearances';
import { writeAnnotation } from './changeAnnotation';
import { openAnnotation } from './openAnnotation';
import { getPointsKey } from './subtypes';

/** Gives what puts an annotation, a link or a field at a distance from where it is now, in the space of the page. */
export function createAnnotationMover(
  engine: Engine,
  pageId: PageId,
  id: AnnotationId,
): (distance: Point) => void {
  const { pdfium } = engine;
  const { own, pointsKey } = openAnnotation(
    engine,
    pageId,
    id,
    (annotation) => ({
      own: readAnnotationProperties(pdfium, annotation),
      pointsKey: getPointsKey(pdfium.FPDFAnnot_GetSubtype(annotation)),
    }),
  );
  const [left, top, right, bottom] = own.rectangle;
  let current = own;

  return ({ x, y }) => {
    const next: AnnotationProperties = {
      ...own,
      paths: own.paths.map((path) =>
        path.map((point) => ({ x: point.x + x, y: point.y + y })),
      ),
      rectangle: [left + x, top + y, right + x, bottom + y],
    };

    openAnnotation(engine, pageId, id, (annotation) => {
      if (pointsKey) {
        writeAnnotation(engine, annotation, current, next, {
          isAppearanceWritten: pointsKey === 'QuadPoints',
          isOriginal: hasOriginalAppearance(engine, annotation),
        });
      } else {
        pdfium.withMemory((allocator) =>
          pdfium.EPDFAnnot_SetRect(
            annotation,
            allocator.floats(next.rectangle),
          ),
        );
      }
    });
    current = next;
  };
}
