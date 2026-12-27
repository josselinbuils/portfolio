import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { getPendingChanges } from '../getPendingChanges';

/** A run of pages numbered together, such as `i, ii, iii`. */
export type PageLabelSection = {
  firstNumber: number;
  /** Place in the document. */
  firstPage: number;
  prefix: string;
  style: number;
};

/** The sections once the pages are in another order: each page stays in its own, whose numbers stay in a row. */
export function moveSections(
  sections: PageLabelSection[],
  pageIds: PageId[],
  isAdded: (id: PageId) => boolean,
): PageLabelSection[] {
  const movedSections: PageLabelSection[] = [];
  const nextNumbers = new Map<PageLabelSection, number>();
  let current: PageLabelSection | undefined;

  pageIds.forEach((id, index) => {
    // A page from elsewhere is numbered like the one before it
    const section =
      (isAdded(id) && current) ||
      (sections.findLast(({ firstPage }) => firstPage <= id) ?? sections[0]);
    const number = nextNumbers.get(section) ?? section.firstNumber;

    if (section !== current) {
      movedSections.push({ ...section, firstNumber: number, firstPage: index });
      current = section;
    }
    nextNumbers.set(section, number + 1);
  });
  return movedSections;
}

/** Runs the callback with the numbers of the pages in the order of the list. */
export function withPageLabels<Result>(
  engine: Engine,
  pageIds: PageId[],
  callback: () => Result,
): Result {
  const { document, pdfium } = engine;
  const { addedPages } = getPendingChanges(document);
  const sections = readSections(engine);

  if (
    sections.length === 0 ||
    (pageIds.length === pdfium.FPDF_GetPageCount(document.handle) &&
      pageIds.every((id, index) => id === index))
  ) {
    return callback();
  }
  try {
    writeSections(
      engine,
      moveSections(sections, pageIds, (id) => addedPages.has(id)),
    );
    return callback();
  } finally {
    writeSections(engine, sections);
  }
}

function readSections({ document, pdfium }: Engine): PageLabelSection[] {
  const { handle } = document;

  return Array.from(
    { length: Math.max(0, pdfium.EPDFDoc_GetPageLabelSectionCount(handle)) },
    (_, index) =>
      pdfium.withMemory((allocator) => {
        const numbers = allocator.empty(12);
        const prefix = pdfium.readText('utf-16le', (buffer, size) =>
          pdfium.EPDFDoc_GetPageLabelSectionAt(
            handle,
            index,
            buffer,
            size,
            numbers,
            numbers + 4,
            numbers + 8,
          ),
        );
        const [firstPage, style, firstNumber] = pdfium.readInts(numbers, 3);

        return { firstNumber, firstPage, prefix, style };
      }),
  );
}

function writeSections(
  { document, pdfium }: Engine,
  sections: PageLabelSection[],
): void {
  pdfium.withMemory((allocator) => {
    pdfium.EPDFDoc_SetPageLabelSections(
      document.handle,
      allocator.ints(sections.map(({ firstPage }) => firstPage)),
      allocator.ints(sections.map(({ style }) => style)),
      allocator.ints(sections.map(({ firstNumber }) => firstNumber)),
      allocator.ints(sections.map(({ prefix }) => allocator.utf16(prefix))),
      sections.length,
    );
  });
}
