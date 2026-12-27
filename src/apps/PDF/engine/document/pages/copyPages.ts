import { type DocumentHandle } from '../../core/handles';
import { type Pdfium } from '../../core/loadPdfium';

/** Adds copies of these pages at the end of another document of PDFium, with their fields and annotations. */
export function copyPages(
  pdfium: Pdfium,
  source: DocumentHandle,
  pages: number[],
  target: DocumentHandle,
): void {
  pdfium.withMemory((allocator) => {
    const tag = allocator.utf8('Producer');
    const producer = pdfium.readText('utf-16le', (buffer, size) =>
      pdfium.FPDF_GetMetaText(target, tag, buffer, size),
    );
    const isCopied = pdfium.EPDFDoc_ImportPages(
      target,
      source,
      allocator.ints(pages),
      pages.length,
      pdfium.FPDF_GetPageCount(target),
      0,
    );

    // PDFium takes itself for the app that made the document
    pdfium.EPDF_SetMetaText(
      target,
      tag,
      producer ? allocator.utf16(producer) : 0,
    );

    if (!isCopied) {
      throw new Error('These pages could not be copied.');
    }
  });
}
