import { type Selection } from '../useSelectionStore';

/** The contour of the selection, in canvas pixels. */
export function toPath({ outline, x, y }: Selection): Path2D {
  const path = new Path2D();

  path.addPath(new Path2D(outline), new DOMMatrix().translate(x, y));

  return path;
}
