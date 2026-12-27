import { type PageObjectHandle } from '../../core/handles';
import { type Pdfium } from '../../core/loadPdfium';
import { addMark, getMarkName, getMarkValue, readMarks } from './marks';
import { OBJECT_TYPE, type PageContent } from './PageContent';

/** Row of a text added by the app, that can have several ones. */
export type BlockRow = {
  /** Number of the text in the page. */
  block: number;
  /** Rank in the text, the empty ones being counted. */
  row: number;
};

/** Written in the file around each row, so that the text can be changed as a whole later. */
const MARK_NAME = 'PDFEditorText';

export function markBlockRow(
  content: PageContent,
  object: PageObjectHandle,
  { block, row }: BlockRow,
): void {
  addMark(content, object, MARK_NAME, { Block: block, Row: row });
}

/** Nothing if the text is not one that the app added. */
export function readBlockRow(
  pdfium: Pdfium,
  object: PageObjectHandle,
): BlockRow | undefined {
  const mark = readMarks(pdfium, object).find(
    (other) => getMarkName(pdfium, other) === MARK_NAME,
  );

  return (
    mark && {
      block: getMarkValue(pdfium, mark, 'Block') ?? 0,
      row: getMarkValue(pdfium, mark, 'Row') ?? 0,
    }
  );
}

/** Those of the texts that the app added to the page. */
export function readBlockRows(
  content: PageContent,
): Map<PageObjectHandle, BlockRow> {
  const { pdfium } = content;

  return new Map(
    content.readObjects().flatMap((object) => {
      const row =
        pdfium.FPDFPageObj_GetType(object) === OBJECT_TYPE.text &&
        readBlockRow(pdfium, object);

      return row ? [[object, row]] : [];
    }),
  );
}
