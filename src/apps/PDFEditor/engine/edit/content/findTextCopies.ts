import { type PageObjectHandle } from '../../core/handles';
import { readTextCodes } from './objectMemory';
import { OBJECT_TYPE, type PageContent, readMatrix } from './PageContent';
import { type PageText } from './readPageText';

/** Compared to the size of the letters. */
const MAX_DISTANCE = 0.2;

/**
 * The texts that are drawn again at the same place, to make them bold or to
 * give them a shadow: only the first one is read.
 */
export function findTextCopies(
  content: PageContent,
  { objects: readTexts }: PageText,
  objects: PageObjectHandle[],
): PageObjectHandle[] {
  const { pdfium } = content;
  const describe = (object: PageObjectHandle) => {
    const [, , c, d, x, y] = readMatrix(pdfium, object);

    return {
      codes: readTextCodes(pdfium, object).codes.join(),
      height: Math.hypot(c, d) * (readTexts.get(object)?.size ?? 1),
      x,
      y,
    };
  };
  const texts = objects.map(describe);

  return content.readObjects().filter((object) => {
    if (
      readTexts.has(object) ||
      pdfium.FPDFPageObj_GetType(object) !== OBJECT_TYPE.text
    ) {
      return false;
    }
    const copy = describe(object);

    return texts.some(
      ({ codes, height, x, y }) =>
        codes === copy.codes &&
        Math.hypot(x - copy.x, y - copy.y) <= height * MAX_DISTANCE,
    );
  });
}
