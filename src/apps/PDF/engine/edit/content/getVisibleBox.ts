import { type Box } from '../../../types/Geometry';
import { getPointsBox, transformPoint } from '../../core/geometry';
import { type PageObjectHandle } from '../../core/handles';
import { getShownBox } from './getBounds';
import { type PageContent } from './PageContent';
import { readClip } from './readClip';

/** Of an object drawn by the page, as it is shown. Nothing when it is out of the page or of what cuts it. */
export function getVisibleBox(
  { page, pdfium }: PageContent,
  object: PageObjectHandle,
): Box | undefined {
  const boxes = [
    page.box,
    ...(readClip(pdfium, object) ?? []).map((points) =>
      getPointsBox(points.map((point) => transformPoint(page.matrix, point))),
    ),
    getShownBox(pdfium, object, page.matrix),
  ];
  const x = Math.max(...boxes.map((box) => box.x));
  const y = Math.max(...boxes.map((box) => box.y));
  const width = Math.min(...boxes.map((box) => box.x + box.width)) - x;
  const height = Math.min(...boxes.map((box) => box.y + box.height)) - y;

  return width >= 0 && height >= 0 ? { height, width, x, y } : undefined;
}
