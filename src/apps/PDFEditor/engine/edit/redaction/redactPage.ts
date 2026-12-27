import { type Box } from '../../../types/Geometry';
import { getFrameCorners, invert, transformPoint } from '../../core/geometry';
import { type PageObjectHandle } from '../../core/handles';
import { removeMarks } from '../content/marks';
import { type PageContent } from '../content/PageContent';
import { findTiledObjects } from './findTiledObjects';
import { removePhrases } from './removePhrases';

/** The upper corners then the lower ones, when they are given clockwise from the top left one. */
const CORNERS_ORDER = [0, 1, 3, 2];

/**
 * Removes what is under some areas, that become black, and the descriptions of
 * the rest that repeat the removed phrases. The page still draws its own
 * objects at the end: it has to draw the returned ones instead.
 */
export function redactPage(
  content: PageContent,
  areas: Box[],
  phrases: string[][],
): PageObjectHandle[] {
  const { page, pdfium } = content;
  const toPage = invert(page.matrix);
  const objects = content.readObjects();

  // It is done on new objects, for the ones of the page to be able to come back
  pdfium.FPDFPage_GenerateContent(page.handle);
  content.setObjects([]);
  page.reload();

  const copies = content.readObjects();

  if (copies.length === objects.length) {
    copies.forEach((copy, index) =>
      content.setId(copy, content.getId(objects[index])),
    );
  }
  findTiledObjects(content, areas).forEach((object) => {
    pdfium.FPDFPage_RemoveObject(page.handle, object);
    pdfium.FPDFPageObj_Destroy(object);
  });

  const isDone = pdfium.withMemory((allocator) =>
    pdfium.EPDFText_RedactInQuads(
      page.handle,
      allocator.floats(
        areas.flatMap((area) => {
          const corners = getFrameCorners({ ...area, angle: 0 });

          return CORNERS_ORDER.flatMap((index) => {
            const { x, y } = transformPoint(toPage, corners[index]);
            return [x, y];
          });
        }),
      ),
      areas.length,
      1,
      1,
    ),
  );
  const redactedObjects = content.readObjects();

  redactedObjects.forEach((object) =>
    removeMarks(
      pdfium,
      object,
      (text) => removePhrases(text, phrases) !== text,
    ),
  );

  content.setObjects(objects);

  if (!isDone) {
    throw new Error('What is under these areas cannot be removed.');
  }
  return redactedObjects;
}
