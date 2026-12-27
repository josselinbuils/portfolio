import { type Box } from '../../types/Geometry';
import {
  getPageMatrix,
  getPointsBox,
  type Matrix,
  transformPoint,
} from './geometry';
import { type DocumentHandle, type PageHandle } from './handles';
import { type Pdfium } from './loadPdfium';

export type PageGeometry = {
  /** What is shown of the page, from 0, 0. */
  box: Box;
  /** From the space of the page to the shown one. */
  matrix: Matrix;
};

export function readPageGeometry(
  pdfium: Pdfium,
  document: DocumentHandle,
  page: PageHandle,
  index: number,
): PageGeometry {
  return pdfium.withMemory((allocator) => {
    const pageBox = allocator.empty(16);
    const unit = allocator.empty(4);

    pdfium.FPDF_GetPageBoundingBox(page, pageBox);
    pdfium.EPDF_GetPageUserUnitByIndex(document, index, unit);
    const [left, top, right, bottom] = pdfium.readFloats(pageBox, 4);
    const matrix = getPageMatrix(
      { bottom, left, right, top },
      pdfium.FPDFPage_GetRotation(page),
      pdfium.readFloats(unit, 1)[0],
    );

    return {
      box: getPointsBox([
        transformPoint(matrix, { x: left, y: top }),
        transformPoint(matrix, { x: right, y: bottom }),
      ]),
      matrix,
    };
  });
}
