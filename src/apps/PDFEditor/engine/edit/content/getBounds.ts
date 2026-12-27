import { type Box } from '../../../types/Geometry';
import {
  getPointsBox,
  type Matrix,
  type PageBox,
  transformPoint,
} from '../../core/geometry';
import { type PageObjectHandle } from '../../core/handles';
import { type Pdfium } from '../../core/loadPdfium';

/** In the space of what draws the object. */
export function getBounds(pdfium: Pdfium, object: PageObjectHandle): PageBox {
  return pdfium.withMemory((allocator) => {
    const bounds = allocator.empty(16);

    pdfium.FPDFPageObj_GetBounds(
      object,
      bounds,
      bounds + 4,
      bounds + 8,
      bounds + 12,
    );
    const [left, bottom, right, top] = pdfium.readFloats(bounds, 4);

    return { bottom, left, right, top };
  });
}

/** On the page as it is shown, with the matrix that leads to it. */
export function getShownBox(
  pdfium: Pdfium,
  object: PageObjectHandle,
  matrix: Matrix,
): Box {
  const { bottom, left, right, top } = getBounds(pdfium, object);

  return getPointsBox([
    transformPoint(matrix, { x: left, y: bottom }),
    transformPoint(matrix, { x: right, y: bottom }),
    transformPoint(matrix, { x: right, y: top }),
    transformPoint(matrix, { x: left, y: top }),
  ]);
}
