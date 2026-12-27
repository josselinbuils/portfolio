import { type ObjectId } from '../../../types/PageObject';
import { encodePng } from '../../core/encodePng';
import { type PageObjectHandle } from '../../core/handles';
import { type PageContent, readMatrix } from '../content/PageContent';
import { findPicture } from './findPicture';
import { readPixelSize } from './readPixelSize';

const COLORSPACE_CMYK = 3;
/** In FPDF_IMAGEOBJ_METADATA. */
const COLORSPACE_OFFSET = 20;
const JPEG_FILTER = 'DCTDecode';
const METADATA_SIZE = 28;

/** The file of a picture, or a PNG when it is not one that the browser can read or when it has a transparency. */
export function getPicture(content: PageContent, id: ObjectId): Blob {
  const { pdfium } = content;
  const picture = findPicture(content, id);
  const { height, isOpaque, pixels, width } = readPixels(content, picture);

  if (isOpaque && isJpeg(content, picture)) {
    const data = pdfium.withMemory((allocator) => {
      const size = pdfium.FPDFImageObj_GetImageDataRaw(picture, 0, 0);
      const buffer = allocator.empty(size);

      pdfium.FPDFImageObj_GetImageDataRaw(picture, buffer, size);
      return pdfium.readBytes(buffer, size);
    });
    return new Blob([data], { type: 'image/jpeg' });
  }
  return encodePng(pdfium, pixels, width, height);
}

function isJpeg(
  { page, pdfium }: PageContent,
  picture: PageObjectHandle,
): boolean {
  if (pdfium.FPDFImageObj_GetImageFilterCount(picture) !== 1) {
    return false;
  }
  const filter = pdfium.readText('utf-8', (buffer, size) =>
    pdfium.FPDFImageObj_GetImageFilter(picture, 0, buffer, size),
  );
  const colorspace = pdfium.withMemory((allocator) => {
    const metadata = allocator.empty(METADATA_SIZE);

    pdfium.FPDFImageObj_GetImageMetadata(picture, page.handle, metadata);
    return pdfium.readInts(metadata + COLORSPACE_OFFSET, 1)[0];
  });

  // Browsers and PDFium do not read the inverted colours of these ones the same way
  return filter === JPEG_FILTER && colorspace !== COLORSPACE_CMYK;
}

/** At its own size, whatever the one that it has in the page. */
function readPixels(
  content: PageContent,
  picture: PageObjectHandle,
): { height: number; isOpaque: boolean; pixels: Uint8Array; width: number } {
  const { engine, page, pdfium } = content;
  const { pixelHeight: height, pixelWidth: width } = readPixelSize(
    content,
    picture,
  );
  const matrix = readMatrix(pdfium, picture);
  const setMatrix = (values: number[]) =>
    pdfium.withMemory((allocator) =>
      pdfium.FPDFPageObj_SetMatrix(picture, allocator.floats(values)),
    );

  setMatrix([width, 0, 0, height, 0, 0]);
  const bitmap = pdfium.FPDFImageObj_GetRenderedBitmap(
    engine.document.handle,
    page.handle,
    picture,
  );

  setMatrix(matrix);

  if (!bitmap) {
    throw new Error('This picture is damaged and cannot be read.');
  }
  const pixels = pdfium.readBytes(
    pdfium.FPDFBitmap_GetBuffer(bitmap),
    width * height * 4,
  );
  let isOpaque = true;

  pdfium.FPDFBitmap_Destroy(bitmap);

  // Blue comes first
  for (let index = 0; index < pixels.length; index += 4) {
    const blue = pixels[index];

    pixels[index] = pixels[index + 2];
    pixels[index + 2] = blue;
    isOpaque &&= pixels[index + 3] === 255;
  }
  return { height, isOpaque, pixels, width };
}
