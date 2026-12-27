import { type Box } from '../../../types/Geometry';
import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { readTextLines } from '../../core/readTextLines';
import { readContent } from '../content/PageContent';
import { cleanDocumentTexts } from './cleanDocumentTexts';
import { findHiddenCopies } from './findHiddenCopies';
import { findRemovedPhrases } from './findRemovedPhrases';
import { findTiledObjects } from './findTiledObjects';
import { findTouchedAnnotations } from './findTouchedAnnotations';
import { groupAreas } from './groupAreas';
import { hasWordOf, removePhrases } from './removePhrases';

/** What has to be known before what is under some areas is removed. */
export function checkRedactions(
  engine: Engine,
  areas: { box: Box; pageId: PageId }[],
): string[] {
  const { document, pdfium } = engine;
  const groups = groupAreas(areas);
  const { ids, isFieldShared } = findTouchedAnnotations(engine, groups);
  const phrases = groups.flatMap(({ boxes, pageId }) =>
    findRemovedPhrases(readTextLines(pdfium, document.getPage(pageId)), boxes),
  );
  const annotationCount = [...ids.values()].reduce(
    (count, { size }) => count + size,
    0,
  );
  const drawingCount = groups.reduce(
    (count, { boxes, pageId }) =>
      count + findTiledObjects(readContent(engine, pageId), boxes).length,
    0,
  );
  const sentences: string[] = [];

  if (annotationCount > 0) {
    sentences.push(
      annotationCount === 1
        ? 'The note, link or field that touches the areas is removed whole.'
        : `The ${annotationCount} notes, links or fields that touch the areas are removed whole.`,
    );
  }
  if (isFieldShared) {
    sentences.push(
      'A field goes with its other places in the document, that show the same value.',
    );
  }
  if (drawingCount > 0) {
    sentences.push(
      `What is painted with a pattern under the areas is removed whole: ${drawingCount === 1 ? '1 drawing' : `${drawingCount} drawings`}.`,
    );
  }
  if (phrases.length > 0) {
    sentences.push(
      'The gaps left in the lines still show how wide the removed words were.',
    );
  }
  if (cleanDocumentTexts(engine, phrases)) {
    sentences.push(
      'The properties and the outline of the document lose the same words.',
    );
  }
  const keptTitle = removePhrases(document.info.title, phrases);

  if (hasWordOf(keptTitle, phrases)) {
    sentences.push(`The title of the document stays “${keptTitle}”.`);
  }
  const { isComplete, pageIds } = findHiddenCopies(engine, phrases);
  const pageNumbers = pageIds.map((id) => document.pageIds.indexOf(id) + 1);

  if (pageNumbers.length > 0) {
    sentences.push(
      `The same words stay out of sight around what is shown of page ${pageNumbers.join(', ')}.`,
    );
  }
  if (!isComplete) {
    sentences.push(
      'This document is long: some pages may hold the same words out of sight.',
    );
  }
  if (pdfium.FPDFDoc_GetAttachmentCount(document.handle) > 0) {
    sentences.push(
      'The files attached to the document are kept as they are: they can hold the same text.',
    );
  }
  return sentences;
}
