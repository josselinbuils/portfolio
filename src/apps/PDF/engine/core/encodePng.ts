import { type Pdfium } from './loadPdfium';

const COMPRESSION = 6;

/** From pixels in red, green, blue and opacity. */
export function encodePng(
  pdfium: Pdfium,
  pixels: Uint8Array,
  width: number,
  height: number,
): Blob {
  return pdfium.withMemory((allocator) => {
    const result = allocator.empty(4);
    const size = pdfium.EPDF_PNG_EncodeRGBA(
      allocator.bytes(pixels),
      width,
      height,
      width * 4,
      COMPRESSION,
      result,
    );
    const [buffer] = pdfium.readInts(result, 1);

    if (size === 0) {
      throw new Error('This picture could not be saved.');
    }
    try {
      return new Blob([pdfium.readBytes(buffer, size)], { type: 'image/png' });
    } finally {
      pdfium.EPDF_FreeBuffer(buffer);
    }
  });
}
