import { type Matrix } from '../../core/geometry';
import { type PageObjectHandle } from '../../core/handles';
import { type Pdfium } from '../../core/loadPdfium';
import { hasPattern } from './objectMemory';
import { OBJECT_TYPE, type PageContent } from './PageContent';

/** Not when it is filled with a pattern, that would stay where it is. */
export function canMove(
  { engine, pdfium }: PageContent,
  object: PageObjectHandle,
): boolean {
  const type = pdfium.FPDFPageObj_GetType(object);

  return (
    type === OBJECT_TYPE.picture ||
    type === OBJECT_TYPE.form ||
    !hasPattern(pdfium, engine.document.handle, object)
  );
}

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
