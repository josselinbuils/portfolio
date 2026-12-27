import { type Axis } from '../../../store/utils/axis';
import { type Position } from '../../../types/Workbook';
import {
  getRangeRect,
  getScrollTo,
  type GridView,
  HEADER_HEIGHT,
} from './view';

type Side = {
  axis: Axis;
  /** Where the cells that scroll start. */
  frozenEnd: number;
  /** Where the cells start. */
  start: number;
};

/**
 * Scroll position of a view that has another zoom, or other sizes of cells, than the last one:
 * keeps what is at a point of the page, or without any point the first cells and the active one.
 */
export function getZoomedScroll(
  last: GridView,
  view: GridView,
  active: Position,
  point?: { x: number; y: number },
): { left: number; top: number } {
  const { x, y } = point ?? { x: 0, y: 0 };
  const scroll = {
    left: keepPoint(
      {
        axis: last.columns,
        frozenEnd: last.frozenRight,
        start: last.headerWidth,
      },
      {
        axis: view.columns,
        frozenEnd: view.frozenRight,
        start: view.headerWidth,
      },
      last.scrollLeft,
      x / last.zoom,
      x / view.zoom,
    ),
    top: keepPoint(
      { axis: last.rows, frozenEnd: last.frozenBottom, start: HEADER_HEIGHT },
      { axis: view.rows, frozenEnd: view.frozenBottom, start: HEADER_HEIGHT },
      last.scrollTop,
      y / last.zoom,
      y / view.zoom,
    ),
  };

  return point || !isShown(last, active)
    ? scroll
    : getScrollTo(
        { ...view, scrollLeft: scroll.left, scrollTop: scroll.top },
        active,
      );
}

function isShown(view: GridView, { column, row }: Position): boolean {
  const { height, width, x, y } = getRangeRect(view, {
    bottom: row,
    left: column,
    right: column,
    top: row,
  });

  return (
    (column < view.frozen.columns || x + width > view.frozenRight) &&
    (row < view.frozen.rows || y + height > view.frozenBottom) &&
    x < view.width &&
    y < view.height
  );
}

/** In one direction. A point that is not over the cells that scroll stands for the first one of them. */
function keepPoint(
  last: Side,
  next: Side,
  lastScroll: number,
  lastPoint: number,
  nextPoint: number,
): number {
  const isFirst = lastPoint < last.frozenEnd;
  const offset =
    (isFirst ? last.frozenEnd : lastPoint) - last.start + lastScroll;
  // The cells do not all grow as much, since their sizes are rounded
  const index = last.axis.getIndex(offset);
  const part =
    (offset - last.axis.getOffset(index)) / (last.axis.getSize(index) || 1);

  return Math.max(
    next.axis.getOffset(index) +
      part * next.axis.getSize(index) +
      next.start -
      (isFirst ? next.frozenEnd : nextPoint),
    0,
  );
}
