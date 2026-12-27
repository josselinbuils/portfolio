import { type PageObjectHandle } from '../../core/handles';
import { type PageContent } from '../content/PageContent';

export function readPixelSize(
  { pdfium }: PageContent,
  picture: PageObjectHandle,
): { pixelHeight: number; pixelWidth: number } {
  const [pixelWidth, pixelHeight] = pdfium.withMemory((allocator) => {
    const size = allocator.empty(8);

    pdfium.FPDFImageObj_GetImagePixelSize(picture, size, size + 4);
    return pdfium.readInts(size, 2);
  });
  return { pixelHeight, pixelWidth };
}
