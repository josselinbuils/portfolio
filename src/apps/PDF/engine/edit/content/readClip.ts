import { type Point } from '../../../types/Geometry';
import { type PageObjectHandle } from '../../core/handles';
import { type Pdfium } from '../../core/loadPdfium';

const NO_CLIP = -1;

/**
 * The points of each shape that an object is only shown in, in the space of
 * what draws it. Nothing when it is not cut, no shape when a text cuts it.
 */
export function readClip(
  pdfium: Pdfium,
  object: PageObjectHandle,
): Point[][] | undefined {
  const clip = pdfium.FPDFPageObj_GetClipPath(object);
  const count = clip ? pdfium.FPDFClipPath_CountPaths(clip) : NO_CLIP;

  if (count === NO_CLIP) {
    return undefined;
  }
  return pdfium.withMemory((allocator) => {
    const buffer = allocator.empty(8);

    return Array.from({ length: count }, (_, pathIndex) =>
      Array.from(
        { length: pdfium.FPDFClipPath_CountPathSegments(clip, pathIndex) },
        (__, segmentIndex) => {
          pdfium.FPDFPathSegment_GetPoint(
            pdfium.FPDFClipPath_GetPathSegment(clip, pathIndex, segmentIndex),
            buffer,
            buffer + 4,
          );
          const [x, y] = pdfium.readFloats(buffer, 2);
          return { x, y };
        },
      ),
    );
  });
}
