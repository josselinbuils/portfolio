import { type Box } from '../../../types/Geometry';

/** In points of the page, with a margin that is a part of the window. */
export function getVisiblePart(
  { clientHeight, clientWidth, scrollLeft, scrollTop }: Element,
  page: Box,
  scale: number,
  marginPart = 0.2,
): Box | undefined {
  const marginX = clientWidth * marginPart;
  const marginY = clientHeight * marginPart;
  const left = Math.max(scrollLeft - marginX, page.x);
  const right = Math.min(
    scrollLeft + clientWidth + marginX,
    page.x + page.width,
  );
  const top = Math.max(scrollTop - marginY, page.y);
  const bottom = Math.min(
    scrollTop + clientHeight + marginY,
    page.y + page.height,
  );

  return right > left && bottom > top
    ? {
        height: (bottom - top) / scale,
        width: (right - left) / scale,
        x: (left - page.x) / scale,
        y: (top - page.y) / scale,
      }
    : undefined;
}
