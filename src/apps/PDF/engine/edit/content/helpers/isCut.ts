import { type Point } from '../../../../types/Geometry';
import { getPointsBox } from '../../../core/geometry';
import { type PageObjectHandle } from '../../../core/handles';
import { type Pdfium } from '../../../core/loadPdfium';
import { getBounds } from '../getBounds';
import { readClip } from '../readClip';

/** In points: the clip of a text is often its own box. */
const MARGIN = 1;
/** With the last one, that goes back to the first one. */
const RECTANGLE_POINTS = 5;

/** Whether the clip of an object can hide a part of it. Only rectangles are looked at. */
export function isCut(pdfium: Pdfium, object: PageObjectHandle): boolean {
  const paths = readClip(pdfium, object);

  if (!paths) {
    return false;
  }
  if (paths.length === 0) {
    // Cut by the shape of a text
    return true;
  }
  const { bottom, left, right, top } = getBounds(pdfium, object);

  return paths.some((points) => {
    const box = getPointsBox(points);

    return !(
      isRectangle(points) &&
      box.x <= left + MARGIN &&
      box.y <= bottom + MARGIN &&
      box.x + box.width >= right - MARGIN &&
      box.y + box.height >= top - MARGIN
    );
  });
}

function isRectangle(points: Point[]): boolean {
  return (
    points.length === RECTANGLE_POINTS &&
    points.every(({ x, y }, index) => {
      const next = points[(index + 1) % RECTANGLE_POINTS];
      return x === next.x || y === next.y;
    })
  );
}
