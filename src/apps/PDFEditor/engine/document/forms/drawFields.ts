import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { type AnnotationHandle } from '../../core/handles';
import { LoadedPage } from '../../core/LoadedPage';
import { readTextLines } from '../../core/readTextLines';
import { restoreAppearance } from '../annotations/appearances';
import { drawField } from './drawField';
import { FLAG_COMBO_BOX, FLAG_PASSWORD } from './fieldFlags';
import { mapWidgets } from './mapWidgets';
import { type Field, readForm } from './readForm';

/**
 * Draws the fields of these pages whose picture does not show what they hold.
 * Returns whether they all show it, the other ones staying as they were.
 */
export function drawFields(engine: Engine, pageIds: PageId[]): boolean {
  const isUpToDate = (field: Field) =>
    !mapWidgets(engine, field, (annotation) =>
      isShown(field, readAppearanceText(engine, annotation)),
    ).includes(false);

  const draw = (field: Field) => {
    const isDrawn = drawField(engine, field).isDrawn && isUpToDate(field);

    if (!isDrawn) {
      mapWidgets(engine, field, (annotation) =>
        restoreAppearance(engine, annotation),
      );
    }
    return isDrawn;
  };
  const missingFields = readForm(engine).filter(
    (field) =>
      (field.type === 'choice' || field.type === 'text') &&
      field.widgets.some(({ pageId = -1 }) => pageIds.includes(pageId)) &&
      !isUpToDate(field) &&
      // PDFium does not always show what is chosen in a list
      (isList(field) || !draw(field)),
  );
  return missingFields.length === 0;
}

function isList({ flags, type }: Field): boolean {
  return type === 'choice' && !(flags & FLAG_COMBO_BOX);
}

/** From the text of its picture. */
function isShown(field: Field, text: string): boolean {
  const { flags, options, values } = field;
  const [value = ''] = values;

  // Its text does not tell which item is chosen
  if (isList(field)) {
    return value === '' && (text !== '' || options.length === 0);
  }
  if (flags & FLAG_PASSWORD) {
    return (text === '') === (value === '');
  }
  const label = options.find((option) => option.value === value)?.label;
  return text === removeSpaces(label ?? value);
}

function readAppearanceText(
  { pdfium }: Engine,
  annotation: AnnotationHandle,
): string {
  const document = pdfium.EPDFAnnot_ExportAppearance(annotation, 0, 0);

  if (!document) {
    return '';
  }
  try {
    const page = new LoadedPage(pdfium, document, 0);
    const lines = readTextLines(pdfium, page);
    page.close();

    return removeSpaces(
      lines.flatMap(({ letters }) => letters.map(({ text }) => text)).join(''),
    );
  } finally {
    pdfium.FPDF_CloseDocument(document);
  }
}

function removeSpaces(text: string): string {
  return text.replaceAll(/\s/g, '');
}
