import { type Matrix } from '../../core/geometry';
import { type FontHandle, type PageObjectHandle } from '../../core/handles';
import { isCut } from './helpers/isCut';
import { copyMarksWithoutText, hasActualText } from './marks';
import { copyLook, readTextCodes } from './objectMemory';
import { type PageContent } from './PageContent';

export type NewText = {
  codes: number[];
  /** That of the look when there is none. */
  font?: FontHandle;
  /** The object whose colours, lines, clip, transparency and marks are the same. */
  look?: PageObjectHandle;
  /** To the space of the page. */
  matrix: Matrix;
  /** Along the line, in the space of the text, the first one being 0. */
  positions: number[];
  size: number;
};

/** Creates a text object, that is not in the page yet. */
export function createText(
  content: PageContent,
  { codes, font, look, matrix, positions, size }: NewText,
): PageObjectHandle {
  const { engine, pdfium } = content;
  const usedFont = font ?? (look && pdfium.FPDFTextObj_GetFont(look));

  if (!usedFont) {
    throw new TypeError('A text needs a font.');
  }
  const object = pdfium.FPDFPageObj_CreateTextObj(
    engine.document.handle,
    usedFont,
    size,
  );

  if (look) {
    const hasOldText =
      hasActualText(pdfium, look) &&
      readTextCodes(pdfium, look).codes.join() !== codes.join();

    copyLook(
      pdfium,
      look,
      object,
      new Set([
        ...(font === undefined ? [] : ['text']),
        ...(hasOldText ? ['marks'] : []),
        // What is written further would be cut
        ...(isCut(pdfium, look) ? [] : ['clip']),
      ]),
    );

    if (hasOldText) {
      copyMarksWithoutText(content, look, object);
    }
    pdfium.FPDFTextObj_SetTextRenderMode(
      object,
      pdfium.FPDFTextObj_GetTextRenderMode(look),
    );
  }
  pdfium.withMemory((allocator) => {
    pdfium.FPDFText_SetCharcodes(object, allocator.ints(codes), codes.length);

    if (codes.length > 1) {
      pdfium.FPDFText_SetPositions(
        object,
        allocator.floats(positions.slice(1)),
        codes.length - 1,
      );
    }
    pdfium.FPDFPageObj_SetMatrix(object, allocator.floats(matrix));
  });

  const written = readTextCodes(pdfium, object);

  if (written.codes.join() !== codes.join()) {
    pdfium.FPDFPageObj_Destroy(object);
    throw new Error('The letters of this text cannot be written again.');
  }
  return object;
}
