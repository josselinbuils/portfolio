import { FileSource } from './FileSource';
import { type LoadedFile, loadSource } from './loadFile';
import { type Pdfium } from './loadPdfium';

/** Without any page. */
const EMPTY_FILE = `%PDF-1.7
1 0 obj
<</Type/Catalog/Pages 2 0 R>>
endobj
2 0 obj
<</Type/Pages/Count 0/Kids[]>>
endobj
xref
0 3
0000000000 65535 f${' '}
0000000009 00000 n${' '}
0000000054 00000 n${' '}
trailer
<</Size 3/Root 1 0 R>>
startxref
100
%%EOF
`;

/**
 * A new document, to work apart from the open one. PDFium has a function for
 * it, after which some fonts of the files lose their accents.
 */
export function createDocument(pdfium: Pdfium): LoadedFile {
  const { close, handle } = loadSource(
    pdfium,
    new FileSource(new TextEncoder().encode(EMPTY_FILE)),
  );

  if (!handle) {
    throw new TypeError('The empty file could not be read.');
  }
  return { close, handle };
}
