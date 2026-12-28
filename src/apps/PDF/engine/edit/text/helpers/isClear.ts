import { type Box } from '../../../../types/Geometry';
import { drawPage } from '../../../core/drawPage';
import { multiply } from '../../../core/geometry';
import { type PageObjectHandle } from '../../../core/handles';
import { getShownBox } from '../../content/getBounds';
import { OBJECT_TYPE, type PageContent } from '../../content/PageContent';
import { areTouching } from '../../redaction/areTouching';

/** In pixels per point. */
const SCALE = 1.5;
/** In points. */
const TOLERANCE = 1;

/**
 * Whether the text of an area can move in it without leaving something behind,
 * such as a line under a word: the page draws there a single colour, or things
 * that go further on all sides. A text behind is at least `minTextHeight` high.
 */
export function isClear(
  content: PageContent,
  area: Box,
  minTextHeight = 0,
): boolean {
  const { page, pdfium } = content;
  const { pixels } = drawPage(pdfium, page, SCALE, area);
  const colors = new Uint32Array(pixels.buffer);

  if (colors.every((color) => color === colors[0])) {
    return true;
  }
  const inner = {
    height: area.height - 2 * TOLERANCE,
    width: area.width - 2 * TOLERANCE,
    x: area.x + TOLERANCE,
    y: area.y + TOLERANCE,
  };
  const children = content.readFormChildren();

  return [...content.readObjects(), ...children.keys()]
    .filter((object) => pdfium.FPDFPageObj_GetType(object) !== OBJECT_TYPE.form)
    .every((object) => {
      const matrix = children.get(object)?.matrices.at(-1);
      const box = getShownBox(
        pdfium,
        object,
        matrix ? multiply(matrix, page.matrix) : page.matrix,
      );

      return (
        !areTouching(box, inner) ||
        (isInside(inner, box) &&
          (box.height >= minTextHeight ||
            pdfium.FPDFPageObj_GetType(object) !== OBJECT_TYPE.text))
      );
    });
}

/** Does something while the page draws other objects. */
export function withObjects<Result>(
  content: PageContent,
  objects: PageObjectHandle[],
  callback: () => Result,
): Result {
  const pageObjects = content.readObjects();

  content.setObjects(objects);

  try {
    return callback();
  } finally {
    content.setObjects(pageObjects);
  }
}

function isInside(inner: Box, outer: Box): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height
  );
}
