import { type Box } from '../../../types/Geometry';
import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { getPointsBox, type Matrix, transformPoint } from '../../core/geometry';
import { type AnnotationHandle } from '../../core/handles';
import { type Pdfium } from '../../core/loadPdfium';
import { FLAG_NO_ROTATE } from './flags';

/** In the space of the page: `left, top, right, bottom`. */
export type Rectangle = [
  left: number,
  top: number,
  right: number,
  bottom: number,
];

export function getShownBox(
  matrix: Matrix,
  [left, top, right, bottom]: Rectangle,
  isUpright: boolean,
): Box {
  const corner = transformPoint(matrix, { x: left, y: top });
  const box = getPointsBox([
    corner,
    transformPoint(matrix, { x: right, y: bottom }),
  ]);
  // The width and the height are swapped by a quarter turn
  const isTurned = matrix[0] === 0;

  return isUpright
    ? {
        height: isTurned ? box.width : box.height,
        width: isTurned ? box.height : box.width,
        ...corner,
      }
    : box;
}

/** Where the annotation is on the page as it is shown. */
export function readAnnotationBox(
  { document, pdfium }: Engine,
  pageId: PageId,
  annotation: AnnotationHandle,
): Box {
  return getShownBox(
    document.getPageGeometry(pageId).matrix,
    readRectangle(pdfium, annotation),
    (pdfium.FPDFAnnot_GetFlags(annotation) & FLAG_NO_ROTATE) !== 0,
  );
}

export function readRectangle(
  pdfium: Pdfium,
  annotation: AnnotationHandle,
): Rectangle {
  return pdfium.withMemory((allocator) => {
    const rectangle = allocator.empty(16);
    pdfium.EPDFAnnot_GetRect(annotation, rectangle);
    return pdfium.readFloats(rectangle, 4) as Rectangle;
  });
}
