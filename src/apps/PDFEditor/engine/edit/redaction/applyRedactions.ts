import { type Box } from '../../../types/Geometry';
import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { readTextLines } from '../../core/readTextLines';
import { setAnnotationsDeleted } from '../../document/annotations/setAnnotationsDeleted';
import { getPendingChanges } from '../../document/getPendingChanges';
import { editContent } from '../content/PageContent';
import { cleanDocumentTexts } from './cleanDocumentTexts';
import { findRemovedPhrases } from './findRemovedPhrases';
import { findTouchedAnnotations } from './findTouchedAnnotations';
import { groupAreas } from './groupAreas';
import { redactPage } from './redactPage';

/** Removes for good what is under some areas, and what repeats it. */
export function applyRedactions(
  engine: Engine,
  areas: { box: Box; pageId: PageId }[],
): void {
  const { document, pdfium } = engine;
  const pendingChanges = getPendingChanges(document);
  const groups = groupAreas(areas);
  const { ids: annotations } = findTouchedAnnotations(engine, groups);
  const contents = groups.map(({ boxes, pageId }) => ({
    boxes,
    content: editContent(engine, pageId),
  }));

  // Everything that can be refused comes first
  const phrases = contents.flatMap(({ boxes, content }) =>
    findRemovedPhrases(readTextLines(pdfium, content.page), boxes),
  );
  const pages = contents.map(({ boxes, content }) => ({
    content,
    newObjects: redactPage(content, boxes, phrases),
    objects: content.readObjects(),
  }));
  const texts = cleanDocumentTexts(engine, phrases);

  const setDeleted = (areDeleted: boolean) =>
    annotations.forEach((ids, pageId) =>
      setAnnotationsDeleted(engine, pageId, [...ids], areDeleted),
    );

  document.journal.apply({
    pages: [...annotations.keys()],
    redo: () => {
      pages.forEach(({ content, newObjects }) =>
        content.setObjects(newObjects),
      );
      setDeleted(true);
      texts?.redo();
      pendingChanges.redactions.add(phrases);
      // The whole form can be in the file in another format too
      pendingChanges.fieldChangeCount++;
    },
    undo: () => {
      pages.forEach(({ content, objects }) => content.setObjects(objects));
      setDeleted(false);
      texts?.undo();
      pendingChanges.redactions.delete(phrases);
      pendingChanges.fieldChangeCount--;
    },
  });
}
