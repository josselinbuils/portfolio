import { drawPage } from '../core/drawPage';
import { type LoadedPage } from '../core/LoadedPage';
import { type Pdfium } from '../core/loadPdfium';
import { comparePictures } from '../edit/content/comparePictures';

const PICTURE_WIDTH = 400;
/** Part of the pixels, as the numbers are rounded. */
const MAX_DIFFERENT_PART = 0.0002;

/** Compares small pictures of two pages that should look the same. */
export function isPageDifferent(
  pdfium: Pdfium,
  page: LoadedPage,
  otherPage: LoadedPage,
): boolean {
  const scale = PICTURE_WIDTH / page.box.width;
  // A picture kept from a larger drawing does not give the same pixels
  [page, otherPage].forEach(({ handle }) =>
    pdfium.EPDFPage_ResetRenderCache(handle),
  );
  const picture = drawPage(pdfium, page, scale);
  const otherPicture = drawPage(pdfium, otherPage, scale);
  const { height, width } = picture;

  return (
    width !== otherPicture.width ||
    height !== otherPicture.height ||
    comparePictures(picture, otherPicture) > width * height * MAX_DIFFERENT_PART
  );
}
