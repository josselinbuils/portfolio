import { type AnnotationHandle } from '../../core/handles';
import { type Pdfium } from '../../core/loadPdfium';
import {
  readAnnotationText,
  writeAnnotationText,
} from '../annotations/annotationProperties';

export const FONT_HELVETICA = 4;

const FLOAT_SIZE = 4;
/** What gives the font and its size, in the operators of a text. */
const FONT = /(\/\S+\s+)[-+.\d]+(\s+Tf\b)/g;

/**
 * The operators that give the font of a field, its size and its color, with
 * another size if there is one. They can come from the form.
 */
export function getDefaultAppearance(
  pdfium: Pdfium,
  annotation: AnnotationHandle,
  fontSize?: number,
): string {
  const text = readAnnotationText(pdfium, annotation, 'DA');

  if (text.search(FONT) >= 0) {
    return fontSize === undefined
      ? text
      : text.replaceAll(FONT, `$1${fontSize}$2`);
  }
  const { color, font, size } = readDefaultAppearance(pdfium, annotation);
  const [red, green, blue] = color;

  // Only PDFium knows the name of its font in the form
  pdfium.EPDFAnnot_SetDefaultAppearance(
    annotation,
    font < 0 ? FONT_HELVETICA : font,
    fontSize ?? size,
    red,
    green,
    blue,
  );
  const newText = readAnnotationText(pdfium, annotation, 'DA');
  writeAnnotationText(pdfium, annotation, 'DA', text);
  return newText;
}

/** In points, 0 for a text that fits its box. */
export function readFontSize(
  pdfium: Pdfium,
  annotation: AnnotationHandle,
): number {
  return readDefaultAppearance(pdfium, annotation).size;
}

function readDefaultAppearance(
  pdfium: Pdfium,
  annotation: AnnotationHandle,
): { color: number[]; font: number; size: number } {
  return pdfium.withMemory((allocator) => {
    const font = allocator.empty(5 * FLOAT_SIZE);
    const size = font + FLOAT_SIZE;
    const color = size + FLOAT_SIZE;

    pdfium.EPDFAnnot_GetDefaultAppearance(
      annotation,
      font,
      size,
      color,
      color + FLOAT_SIZE,
      color + 2 * FLOAT_SIZE,
    );
    return {
      color: pdfium.readInts(color, 3),
      font: pdfium.readInts(font, 1)[0],
      size: pdfium.readFloats(size, 1)[0],
    };
  });
}
