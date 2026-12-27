import { type StepId } from '../../../../types/Document';
import { type PageId } from '../../../../types/Page';
import { type Engine } from '../../../core/Engine';
import { type PageObjectHandle } from '../../../core/handles';
import { type PageContent, readContent } from '../../content/PageContent';

/**
 * Adds objects in front of a page, as a stream of their own: what the page
 * already has is not written again. The page does not stay loaded for them,
 * with its picture, as a document can have hundreds of scans.
 */
export function appendObjects(
  engine: Engine,
  pageId: PageId,
  create: (content: PageContent) => PageObjectHandle[],
  stepId: StepId,
): void {
  const { document, pdfium } = engine;
  let count = 0;
  /** Those of a page whose objects are kept by other changes. */
  let removedObjects: PageObjectHandle[] | undefined;

  const isEdited = () =>
    document.getEditedPages().some(({ id }) => id === pageId);
  const writePage = ({ page }: PageContent) => {
    if (!pdfium.FPDFPage_GenerateContent(page.handle)) {
      page.reload();
      throw new Error('This page cannot be written again.');
    }
  };

  document.journal.apply(
    {
      pages: [pageId],
      redo: () => {
        const content = readContent(engine, pageId);
        const objects = content.readObjects();
        const newObjects = removedObjects ?? create(content);

        count = newObjects.length;
        removedObjects = undefined;

        if (isEdited()) {
          content.setObjects([...objects, ...newObjects]);
        } else {
          newObjects.forEach((object, index) =>
            pdfium.FPDFPage_InsertObjectAtIndex(
              content.page.handle,
              object,
              objects.length + index,
            ),
          );
          writePage(content);
        }
      },
      undo: () => {
        const content = readContent(engine, pageId);
        const objects = content.readObjects();
        const start = objects.length - count;

        if (isEdited()) {
          content.setObjects(objects.slice(0, start));
          removedObjects = objects.slice(start);
        } else {
          objects.slice(start).forEach((object) => {
            pdfium.FPDFPage_RemoveObject(content.page.handle, object);
            pdfium.FPDFPageObj_Destroy(object);
          });
          writePage(content);
        }
      },
    },
    stepId,
  );
}
