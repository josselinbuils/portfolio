import { type Point } from '../../../types/Geometry';
import { type Matrix, multiply } from '../../core/geometry';
import { type PageObjectHandle } from '../../core/handles';
import { type Pdfium } from '../../core/loadPdfium';
import { OBJECT_TYPE, readMatrix } from './PageContent';
import { transformObject } from './transformObject';

/** Gives what puts an object at a distance from where it is now, with what clips it, in the space of the page. */
export function createObjectMover(
  pdfium: Pdfium,
  object: PageObjectHandle,
): (distance: Point) => void {
  // A shading does not give its own
  const own =
    pdfium.FPDFPageObj_GetType(object) === OBJECT_TYPE.shading
      ? undefined
      : readMatrix(pdfium, object);
  let current: Point = { x: 0, y: 0 };

  return (next) => {
    transformObject(pdfium, object, [
      1,
      0,
      0,
      1,
      next.x - current.x,
      next.y - current.y,
    ]);
    current = next;

    if (own) {
      // Without what is lost by rounding
      const matrix: Matrix = multiply(own, [1, 0, 0, 1, next.x, next.y]);

      pdfium.withMemory((allocator) =>
        pdfium.FPDFPageObj_SetMatrix(object, allocator.floats(matrix)),
      );
    }
  };
}
