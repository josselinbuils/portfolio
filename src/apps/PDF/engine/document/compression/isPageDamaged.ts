import { drawPage } from '../../core/drawPage';
import { type LoadedPage } from '../../core/LoadedPage';
import { type Pdfium } from '../../core/loadPdfium';

/** Of the squares whose mean colors are compared, in pixels: a compressed picture keeps them. */
const CELL_SIZE = 8;
/** Of a mean color, between 0 and 255. */
const MAX_DIFFERENCE = 32;
const PICTURE_WIDTH = 400;

/** Whether something is missing or has other colors, whatever the details that are lost. */
export function isPageDamaged(
  pdfium: Pdfium,
  page: LoadedPage,
  compressedPage: LoadedPage,
): boolean {
  const [colors, compressedColors] = [page, compressedPage].map((item) => {
    // A picture kept from a larger drawing does not give the same pixels
    pdfium.EPDFPage_ResetRenderCache(item.handle);
    const { pixels, width } = drawPage(
      pdfium,
      item,
      PICTURE_WIDTH / item.box.width,
    );

    return getMeanColors(pixels, width);
  });

  return colors.some(
    (color, index) =>
      Math.abs(color - compressedColors[index]) > MAX_DIFFERENCE,
  );
}

function getMeanColors(pixels: Uint8ClampedArray, width: number): number[] {
  const columnCount = Math.ceil(width / CELL_SIZE);
  const sums: number[] = [];

  pixels.forEach((value, index) => {
    const pixel = Math.floor(index / 4);
    const cell =
      Math.floor(Math.floor(pixel / width) / CELL_SIZE) * columnCount +
      Math.floor((pixel % width) / CELL_SIZE);
    const sumIndex = cell * 4 + (index % 4);

    sums[sumIndex] = (sums[sumIndex] ?? 0) + value;
  });
  return sums.map((sum) => sum / CELL_SIZE ** 2);
}
