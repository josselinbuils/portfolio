import { type Matrix } from '../../core/geometry';
import { type PageObjectHandle } from '../../core/handles';
import { type Pdfium } from '../../core/loadPdfium';

/** Moves an object with what clips it, in the space of the page. */
export function transformObject(
  pdfium: Pdfium,
  object: PageObjectHandle,
  matrix: Matrix,
): void {
  pdfium.withMemory((allocator) =>
    pdfium.FPDFPageObj_TransformF(object, allocator.floats(matrix)),
  );
  pdfium.FPDFPageObj_TransformClipPath(object, ...matrix);
}
