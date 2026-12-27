import { type Point } from '../../../../types/Geometry';
import { getPointsBox } from '../../../core/geometry';
import { type PageObjectHandle } from '../../../core/handles';
import { type Pdfium } from '../../../core/loadPdfium';
import { getBounds } from '../getBounds';

const NO_CLIP = -1;
/** In points: the clip of a text is often its own box. */
const MARGIN = 1;
/** With the last one, that goes back to the first one. */
const RECTANGLE_POINTS = 5;

/** Whether the clip of an object can hide a part of it. Only rectangles are looked at. */
export function isCut(pdfium: Pdfium, object: PageObjectHandle): boolean {
  const clip = pdfium.FPDFPageObj_GetClipPath(object);
  const count = clip ? pdfium.FPDFClipPath_CountPaths(clip) : NO_CLIP;

  if (count === NO_CLIP) {
    return false;
  }
  if (count === 0) {
    // Cut by the shape of a text
    return true;
  }
  const { bottom, left, right, top } = getBounds(pdfium, object);

  return pdfium.withMemory((allocator) => {
    const buffer = allocator.empty(8);

    return Array.from({ length: count }, (_, pathIndex) => {
      const points = Array.from(
        { length: pdfium.FPDFClipPath_CountPathSegments(clip, pathIndex) },
        (__, segmentIndex): Point => {
          pdfium.FPDFPathSegment_GetPoint(
            pdfium.FPDFClipPath_GetPathSegment(clip, pathIndex, segmentIndex),
            buffer,
            buffer + 4,
          );
          const [x, y] = pdfium.readFloats(buffer, 2);
          return { x, y };
        },
      );
      const box = getPointsBox(points);

      return !(
        isRectangle(points) &&
        box.x <= left + MARGIN &&
        box.y <= bottom + MARGIN &&
        box.x + box.width >= right - MARGIN &&
        box.y + box.height >= top - MARGIN
      );
    }).some(Boolean);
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
