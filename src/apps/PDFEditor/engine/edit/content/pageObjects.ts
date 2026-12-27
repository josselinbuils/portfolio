import { type PageObjectHandle } from '../../core/handles';
import { type LoadedPage } from '../../core/LoadedPage';
import { type Pdfium } from '../../core/loadPdfium';
import { NO_STREAM, readStream, writeStream } from './objectMemory';

type Page = Pick<LoadedPage, 'handle'>;

/**
 * Has the whole page written again as a single stream. PDFium writes each
 * stream of a page apart: an object could not go in front of those of the next
 * ones, and a new stream would keep the clip or the spacing left by the others.
 */
export function mergeStreams(pdfium: Pdfium, page: Page): void {
  const objects = readPageObjects(pdfium, page);
  const streams = new Set<number>();

  objects.forEach((object, index) => {
    const stream = readStream(pdfium, object);

    if (stream !== NO_STREAM && !streams.has(stream)) {
      // Taking an object off is what makes its stream written again
      pdfium.FPDFPage_RemoveObject(page.handle, object);
      pdfium.FPDFPage_InsertObjectAtIndex(page.handle, object, index);
      streams.add(stream);
    }
  });

  if (streams.size > 0) {
    objects.forEach((object) => writeStream(pdfium, object, 0));
  }
}

export function readPageObjects(
  pdfium: Pdfium,
  { handle }: Page,
): PageObjectHandle[] {
  return Array.from(
    { length: pdfium.FPDFPage_CountObjects(handle) },
    (_, index) => pdfium.FPDFPage_GetObject(handle, index),
  );
}
