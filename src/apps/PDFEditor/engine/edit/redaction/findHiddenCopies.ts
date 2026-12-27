import { type DocumentState } from '../../../types/Document';
import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { type LoadedPage } from '../../core/LoadedPage';
import { type Pdfium } from '../../core/loadPdfium';
import { readTextLines } from '../../core/readTextLines';
import { removePhrases } from './removePhrases';

/** In milliseconds, for each call: the next one goes on. */
const MAX_DURATION = 1000;

const hiddenTexts = new WeakMap<DocumentState, Map<PageId, string>>();

/**
 * The pages that repeat some phrases around the part of them that is shown,
 * where nobody can see them, as when a page was cut in two by cropping copies.
 */
export function findHiddenCopies(
  { document, pdfium }: Engine,
  phrases: string[][],
): { isComplete: boolean; pageIds: PageId[] } {
  if (phrases.length === 0) {
    return { isComplete: true, pageIds: [] };
  }
  const { pageIds, state } = document;
  const texts = hiddenTexts.get(state) ?? new Map<PageId, string>();
  const end = performance.now() + MAX_DURATION;

  hiddenTexts.set(state, texts);

  for (const pageId of pageIds) {
    if (!texts.has(pageId) && performance.now() < end) {
      texts.set(
        pageId,
        document.visitPage(pageId, (page) => readHiddenText(pdfium, page)),
      );
    }
  }
  return {
    isComplete: pageIds.every((pageId) => texts.has(pageId)),
    pageIds: pageIds.filter((pageId) => {
      const text = texts.get(pageId) ?? '';
      return removePhrases(text, phrases) !== text;
    }),
  };
}

function readHiddenText(pdfium: Pdfium, page: LoadedPage): string {
  const shownIndexes = new Set(
    readTextLines(pdfium, page).flatMap(({ letters }) =>
      letters.map(({ charIndex }) => charIndex),
    ),
  );

  return Array.from(
    { length: pdfium.FPDFText_CountChars(page.textPage) },
    (_, index) =>
      shownIndexes.has(index)
        ? ' '
        : String.fromCharCode(pdfium.FPDFText_GetUnicode(page.textPage, index)),
  ).join('');
}
