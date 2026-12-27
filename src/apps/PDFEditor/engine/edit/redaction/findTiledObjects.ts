import { type Box } from '../../../types/Geometry';
import { multiply } from '../../core/geometry';
import { type PageObjectHandle } from '../../core/handles';
import { getShownBox } from '../content/getBounds';
import { hasTiles } from '../content/objectMemory';
import { type PageContent } from '../content/PageContent';
import { areTouching } from './areTouching';

/**
 * What some areas touch and that is painted with a drawing repeated like tiles,
 * which stays whole in the file as long as a part of it is painted.
 */
export function findTiledObjects(
  content: PageContent,
  areas: Box[],
): PageObjectHandle[] {
  const { engine, page, pdfium } = content;
  const isFound = (object: PageObjectHandle, matrix = page.matrix) => {
    const box = getShownBox(pdfium, object, matrix);

    return (
      areas.some((area) => areTouching(area, box)) &&
      hasTiles(pdfium, engine.document.handle, object)
    );
  };

  for (const [child, { matrices }] of content.readFormChildren()) {
    const matrix = matrices.at(-1);

    if (matrix && isFound(child, multiply(matrix, page.matrix))) {
      throw new Error(
        'What is under these areas is painted with a pattern, inside a group, and cannot be removed.',
      );
    }
  }
  return content.readObjects().filter((object) => isFound(object));
}
