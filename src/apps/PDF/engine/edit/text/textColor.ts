import { type PageObjectHandle } from '../../core/handles';
import { type Pdfium } from '../../core/loadPdfium';

/** Render modes of a text, that also tell with which colour it is drawn. */
export const TEXT_MODE = { fillAndStroke: 2, invisible: 3, stroke: 1 } as const;

/** Such as `#1a2b3c`. */
export function getTextColor(pdfium: Pdfium, object: PageObjectHandle): string {
  const isStroked =
    pdfium.FPDFTextObj_GetTextRenderMode(object) === TEXT_MODE.stroke;

  return `#${readColor(pdfium, object, isStroked)
    .slice(0, 3)
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('')}`;
}

/** Red, green, blue and alpha. */
export function readColor(
  pdfium: Pdfium,
  object: PageObjectHandle,
  isStroke: boolean,
): number[] {
  return pdfium.withMemory((allocator) => {
    const color = allocator.ints([0, 0, 0, 255]);
    const read = isStroke
      ? pdfium.FPDFPageObj_GetStrokeColor
      : pdfium.FPDFPageObj_GetFillColor;

    read(object, color, color + 4, color + 8, color + 12);
    return pdfium.readInts(color, 4);
  });
}

/** Its transparency stays the same. */
export function setTextColor(
  pdfium: Pdfium,
  object: PageObjectHandle,
  color: string,
): void {
  const mode = pdfium.FPDFTextObj_GetTextRenderMode(object);
  const value = Number.parseInt(color.slice(1), 16);
  const red = value >> 16;
  const green = (value >> 8) & 0xff;
  const blue = value & 0xff;

  if (mode !== TEXT_MODE.stroke) {
    const [, , , alpha] = readColor(pdfium, object, false);
    pdfium.FPDFPageObj_SetFillColor(object, red, green, blue, alpha);
  }
  if (mode === TEXT_MODE.stroke || mode === TEXT_MODE.fillAndStroke) {
    const [, , , alpha] = readColor(pdfium, object, true);
    pdfium.FPDFPageObj_SetStrokeColor(object, red, green, blue, alpha);
  }
}
