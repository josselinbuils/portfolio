import { type PageId } from '../../types/Page';
import { type DocumentHandle } from './handles';
import { type Pdfium } from './loadPdfium';

/** Quarter turns to the right, from 0 to 3. */
export function readPageTurns(
  pdfium: Pdfium,
  document: DocumentHandle,
  id: PageId,
): number {
  return pdfium.withMemory((allocator) => {
    const rotation = allocator.empty(4);
    pdfium.EPDF_GetPageRotateByIndex(document, id, rotation);
    // In degrees, that a file can write in any way
    return wrapTurns(Math.round(pdfium.readInts(rotation, 1)[0] / 90));
  });
}

export function wrapTurns(turns: number): number {
  return ((turns % 4) + 4) % 4;
}
