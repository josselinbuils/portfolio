import { type Engine } from '../../core/Engine';
import { readAnnotationText } from '../annotations/annotationProperties';
import { keepAppearance } from '../annotations/appearances';
import { withFallbackFont } from './fallbackFont';
import { mapWidgets } from './mapWidgets';
import { type Field } from './readForm';

type Result = {
  isDrawn: boolean;
  /** The first letter that no font has, if there is one. */
  missingLetter: string;
};

/**
 * Draws what a text or a choice holds, in all its places. Each time, PDFium
 * takes memory that it only gives back with the document.
 */
export function drawField(engine: Engine, field: Field): Result {
  const {
    document: { handle },
    pdfium,
  } = engine;

  // Without a font there, PDFium names none in what it draws, which the other apps do not show
  const hasFont = !mapWidgets(engine, field, (annotation) =>
    /^$|\sTf\b/.test(readAnnotationText(pdfium, annotation, 'DA')),
  ).includes(false);

  mapWidgets(engine, field, (annotation) => keepAppearance(engine, annotation));
  pdfium.EPDFDoc_ClearMissingCharacters(handle);

  const isWritten = pdfium.withMemory((allocator) => {
    const count = allocator.empty(4);

    return withFallbackFont(engine, () =>
      pdfium.EPDFForm_RedrawFieldWidgets(handle, field.id, 0, 0, count),
    );
  });
  const missingLetter = pdfium.readText('utf-16le', (buffer, size) =>
    pdfium.EPDFDoc_GetMissingCharacter(handle, 0, buffer, size),
  );

  return {
    isDrawn: hasFont && isWritten !== 0 && !missingLetter,
    missingLetter,
  };
}
