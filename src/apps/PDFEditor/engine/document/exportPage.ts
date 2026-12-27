import { type PageId } from '../../types/Page';
import { drawPage } from '../core/drawPage';
import { encodePng } from '../core/encodePng';
import { type Engine } from '../core/Engine';

/** PNG of the page. */
export function exportPage(
  { document, pdfium }: Engine,
  id: PageId,
  wantedScale: number,
): Blob {
  const { height, pixels, width } = document.visitPage(id, (page) =>
    drawPage(pdfium, page, wantedScale),
  );
  return encodePng(pdfium, new Uint8Array(pixels.buffer), width, height);
}
