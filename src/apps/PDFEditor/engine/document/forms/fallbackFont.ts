import { type Engine } from '../../core/Engine';
import { type Pdfium } from '../../core/loadPdfium';
import { loadFallbackFont } from '../../edit/fonts/loadFallbackFont';

const POLICY_SUBSET = 1;

const fontIds = new WeakMap<Pdfium, number>();

/** The letters that the font of a field does not have are drawn with this one from now on. */
export async function addFallbackFont(pdfium: Pdfium): Promise<void> {
  if (!fontIds.has(pdfium)) {
    const file = await loadFallbackFont({
      family: 'sans',
      isBold: false,
      isItalic: false,
    });
    const id = pdfium.withMemory((allocator) =>
      pdfium.EPDFFont_RegisterMemFont(
        0,
        0,
        -1,
        allocator.bytes(file),
        file.length,
      ),
    );
    fontIds.set(pdfium, id);
  }
}

/** The pages do not use the font: they have to look the same as before. */
export function withFallbackFont<Result>(
  { document, pdfium }: Engine,
  callback: () => Result,
): Result {
  const id = fontIds.get(pdfium);

  if (id) {
    pdfium.EPDFDoc_SetFontEmbeddingPolicy(document.handle, POLICY_SUBSET);
    pdfium.EPDFFont_AddFallbackFont(id, 0);
  }
  try {
    return callback();
  } finally {
    pdfium.EPDFFont_ClearFallbackFonts();
  }
}
