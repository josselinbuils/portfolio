import { type Box } from '../../types/Geometry';
import { type PagePicture } from '../../types/Page';
import { type LoadedPage } from './LoadedPage';
import { type Pdfium } from './loadPdfium';

const FLAG_ANNOTATIONS = 0x01;
/** The form fields. */
const FLAG_WIDGETS = 0x8000;
/** Red first, as in `ImageData`. */
const FLAG_RGBA = 0x10;
/** Above, browsers refuse a canvas or run out of memory. */
const MAX_PIXELS = 2 ** 25;
const MAX_SIDE = 2 ** 14;
const WHITE = 0xffffffff;

/** Draws the page as it is now, with its annotations and form fields unless only its content is wanted. */
export function drawPage(
  pdfium: Pdfium,
  page: LoadedPage,
  wantedScale: number,
  area: Box = page.box,
  isContentOnly = false,
): PagePicture<Uint8ClampedArray<ArrayBuffer>> {
  const scale = Math.min(
    wantedScale,
    Math.sqrt(MAX_PIXELS / (area.width * area.height)),
    MAX_SIDE / Math.max(area.width, area.height),
  );
  const toPixels = (size: number) => Math.max(1, Math.round(size * scale));
  const height = toPixels(area.height);
  const width = toPixels(area.width);
  const bitmap = pdfium.FPDFBitmap_Create(width, height, 0);

  if (!bitmap) {
    throw new Error('There is not enough memory left to draw this page.');
  }
  try {
    pdfium.FPDFBitmap_FillRect(bitmap, 0, 0, width, height, WHITE);
    pdfium.FPDF_RenderPageBitmap(
      bitmap,
      page.handle,
      -Math.round(area.x * scale),
      -Math.round(area.y * scale),
      toPixels(page.box.width),
      toPixels(page.box.height),
      0,
      isContentOnly ? FLAG_RGBA : FLAG_ANNOTATIONS | FLAG_RGBA | FLAG_WIDGETS,
    );
    const pixels = pdfium.readBytes(
      pdfium.FPDFBitmap_GetBuffer(bitmap),
      width * height * 4,
    );

    return {
      height,
      pixels: new Uint8ClampedArray(pixels.buffer),
      scale,
      width,
    };
  } finally {
    pdfium.FPDFBitmap_Destroy(bitmap);
  }
}
