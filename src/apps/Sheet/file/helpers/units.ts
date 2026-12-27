import { type CellStyle } from '../../types/CellStyle';

/** Width of a digit compared with the size of the font. */
const DIGIT_WIDTH = 0.556;
const NARROW_DIGIT_WIDTH = 0.507;
/** What Excel accepts at most, in digits and in points. */
const MAX_COLUMN_WIDTH = 255;
const MAX_ROW_HEIGHT = 409.5;
const PIXELS_PER_POINT = 96 / 72;
const OFFSETS_PER_PIXEL = 9525;

/** The widths of the files are in digits of the default font. */
export function getDigitWidth({ fontFamily, fontSize }: CellStyle): number {
  const ratio = /calibri|narrow/i.test(fontFamily)
    ? NARROW_DIGIT_WIDTH
    : DIGIT_WIDTH;

  return Math.max(1, Math.round(fontSize * PIXELS_PER_POINT * ratio));
}

export function toColumnPixels(width: number, digitWidth: number): number {
  return Math.trunc(
    width * digitWidth + (Math.trunc(128 / digitWidth) / 256) * digitWidth,
  );
}

export function toColumnWidth(pixels: number, digitWidth: number): number {
  return Math.min(
    Math.round((pixels / digitWidth) * 256) / 256,
    MAX_COLUMN_WIDTH,
  );
}

/** To the unit of the drawings. */
export function toDrawingOffset(pixels: number): number {
  return Math.round(pixels * OFFSETS_PER_PIXEL);
}

/** From the unit of the drawings. */
export function toDrawingPixels(offset: number): number {
  return offset / OFFSETS_PER_PIXEL;
}

export function toPixels(points: number): number {
  return Math.round(points * PIXELS_PER_POINT);
}

export function toRowHeight(pixels: number): number {
  return Math.min(pixels / PIXELS_PER_POINT, MAX_ROW_HEIGHT);
}
