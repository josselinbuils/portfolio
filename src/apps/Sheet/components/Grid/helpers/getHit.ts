import { type Axis } from '../../../store/utils/axis';
import { type Position } from '../../../types/Workbook';
import { getButtonAt } from './buttons';
import { getCellAt, type GridView, HEADER_HEIGHT } from './view';

export type Hit = {
  /** The headers of the columns or of the rows, their corner, or the cells. */
  area: 'cells' | 'column' | 'corner' | 'row';
  /** Line whose end is at the point, on the headers. */
  boundary?: { axis: 'column' | 'row'; index: number; offset: number };
  /** Cell whose button is at the point. */
  button?: Position;
  position: Position;
};

/** In pixels of the page. */
const BOUNDARY_SIZE = 4;

export function getHit(view: GridView, x: number, y: number): Hit {
  const { columns, frozen, headerWidth, rows, scrollLeft, scrollTop, zoom } =
    view;
  const position = getCellAt(view, x, y);

  if (x < headerWidth && y < HEADER_HEIGHT) {
    return { area: 'corner', position };
  }
  if (y < HEADER_HEIGHT) {
    const shift =
      headerWidth - (position.column < frozen.columns ? 0 : scrollLeft);
    const boundary = getBoundary(
      columns,
      position.column,
      x - shift,
      BOUNDARY_SIZE / zoom,
    );

    return {
      area: 'column',
      boundary: boundary && {
        axis: 'column',
        index: boundary.index,
        offset: boundary.offset + shift,
      },
      position,
    };
  }
  if (x < headerWidth) {
    const shift = HEADER_HEIGHT - (position.row < frozen.rows ? 0 : scrollTop);
    const boundary = getBoundary(
      rows,
      position.row,
      y - shift,
      BOUNDARY_SIZE / zoom,
    );

    return {
      area: 'row',
      boundary: boundary && {
        axis: 'row',
        index: boundary.index,
        offset: boundary.offset + shift,
      },
      position,
    };
  }
  return { area: 'cells', button: getButtonAt(view, position, x), position };
}

function getBoundary(
  axis: Axis,
  index: number,
  offset: number,
  margin: number,
): { index: number; offset: number } | undefined {
  const start = axis.getOffset(index);
  const end = start + axis.getSize(index);

  if (Math.abs(end - offset) <= margin) {
    return { index, offset: end };
  }
  return index > 0 && offset - start < margin
    ? { index: index - 1, offset: start }
    : undefined;
}
