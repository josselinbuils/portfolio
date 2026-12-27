import { getObjectSpan } from '../../../file/helpers/changes';
import { COLUMNS_MAX, ROWS_MAX } from '../../../formulas/addresses';
import { getGeometry, roundUp } from '../../../store/geometry';
import { type GridSize } from '../../../store/getGridSize';
import { type Axis } from '../../../store/utils/axis';
import {
  type Position,
  type Range,
  type Sheet,
  type SheetObject,
  type Workbook,
} from '../../../types/Workbook';

export const HEADER_HEIGHT = 32;

const DIGIT_WIDTH = 8;
/** Beyond, too little room would be left to scroll. */
const FROZEN_PART_MAX = 0.7;
const HEADER_MIN_WIDTH = 48;
const HEADER_PADDING = 24;

/** What the grid shows of a sheet, in pixels of the sheet from its top left corner. */
export type GridView = GridViewport & {
  /** Where the cells end, or the grid if it is before. */
  bottom: number;
  columns: Axis;
  frozen: { columns: number; rows: number };
  frozenBottom: number;
  /** Where the cells that scroll start. */
  frozenRight: number;
  headerWidth: number;
  /** Thickness of the lines between the cells. */
  line: number;
  /** Size of a pixel of the screen. */
  pixel: number;
  right: number;
  rows: Axis;
  sheet: Sheet;
  size: GridSize;
  workbook: Workbook;
  /** Pixels of the page for one of the sheet. */
  zoom: number;
};

export type GridViewport = {
  height: number;
  scrollLeft: number;
  scrollTop: number;
  width: number;
};

/** Part of the grid between its headers and its frozen rows and columns. */
export type Pane = {
  range: Range;
  rect: Rect;
  /** Between the offsets of the axes and the pixels of the grid. */
  shift: { x: number; y: number };
};

export type Rect = { height: number; width: number; x: number; y: number };

/** The viewport is in pixels of the page. */
export function createView(
  workbook: Workbook,
  sheet: Sheet,
  viewport: GridViewport,
  zoom = 1,
  pixelRatio = 1,
  size: GridSize = { columns: COLUMNS_MAX, rows: ROWS_MAX },
): GridView {
  const scale = zoom * pixelRatio;
  const pixel = 1 / scale;
  const { columns, rows } = getGeometry(workbook, sheet, pixel);
  const height = viewport.height / zoom;
  const scrollLeft = Math.round(viewport.scrollLeft * pixelRatio) * pixel;
  const scrollTop = Math.round(viewport.scrollTop * pixelRatio) * pixel;
  const width = viewport.width / zoom;
  const lastRow = Math.min(rows.getIndex(scrollTop + height), size.rows - 1);
  const headerWidth = roundUp(
    Math.max(
      String(lastRow + 1).length * DIGIT_WIDTH + HEADER_PADDING,
      HEADER_MIN_WIDTH,
    ),
    pixel,
  );
  const frozen = {
    columns: fit(columns, sheet.frozen.columns, width - headerWidth),
    rows: fit(rows, sheet.frozen.rows, height - HEADER_HEIGHT),
  };

  return {
    bottom: Math.min(
      HEADER_HEIGHT + rows.getOffset(size.rows) - scrollTop,
      height,
    ),
    columns,
    frozen,
    frozenBottom: HEADER_HEIGHT + rows.getOffset(frozen.rows),
    frozenRight: headerWidth + columns.getOffset(frozen.columns),
    headerWidth,
    height,
    line: Math.max(Math.floor(scale + 0.001), 1) * pixel,
    pixel,
    right: Math.min(
      headerWidth + columns.getOffset(size.columns) - scrollLeft,
      width,
    ),
    rows,
    scrollLeft,
    scrollTop,
    sheet,
    size,
    width,
    workbook,
    zoom,
  };
}

/** Cell at a point, the closest one if the point is over the headers. */
export function getCellAt(view: GridView, x: number, y: number): Position {
  return { column: getColumnAt(view, x), row: getRowAt(view, y) };
}

/** To find a cell among others. */
export function getCellKey({ column, row }: Position): number {
  return row * COLUMNS_MAX + column;
}

/** Where an object is, from the start of the sheet unless there is a shift. */
export function getObjectRect(
  { columns, rows, sheet }: Pick<GridView, 'columns' | 'rows' | 'sheet'>,
  object: SheetObject,
  shift: Pane['shift'] = { x: 0, y: 0 },
): Rect {
  const [column, row] = (
    [
      [columns, 'column'],
      [rows, 'row'],
    ] as const
  ).map(([axis, name]) => {
    const { end, start } = getObjectSpan(sheet, object, name);
    const offset = axis.getOffset(start.index) + start.offset;

    return { offset, size: axis.getOffset(end.index) + end.offset - offset };
  });

  return {
    height: row.size,
    width: column.size,
    x: column.offset + shift.x,
    y: row.offset + shift.y,
  };
}

export function getPanes(view: GridView): Pane[] {
  const {
    bottom,
    columns,
    frozen,
    frozenBottom,
    frozenRight,
    headerWidth,
    height,
    right,
    rows,
    scrollLeft,
    scrollTop,
    width,
  } = view;
  const columnSpans = [
    {
      end: Math.min(frozenRight, width),
      first: 0,
      last: frozen.columns - 1,
      shift: headerWidth,
      start: headerWidth,
    },
    {
      end: right,
      first: getColumnAt(view, frozenRight),
      last: getColumnAt(view, width - 1),
      shift: headerWidth - scrollLeft,
      start: frozenRight,
    },
  ];
  const rowSpans = [
    {
      end: Math.min(frozenBottom, height),
      first: 0,
      last: frozen.rows - 1,
      shift: HEADER_HEIGHT,
      start: HEADER_HEIGHT,
    },
    {
      end: bottom,
      first: getRowAt(view, frozenBottom),
      last: getRowAt(view, height - 1),
      shift: HEADER_HEIGHT - scrollTop,
      start: frozenBottom,
    },
  ];

  return rowSpans.flatMap((rowSpan) =>
    columnSpans
      .filter(
        (columnSpan) =>
          columnSpan.end > columnSpan.start &&
          rowSpan.end > rowSpan.start &&
          columns.getOffset(columnSpan.last + 1) > 0 &&
          rows.getOffset(rowSpan.last + 1) > 0,
      )
      .map((columnSpan) => ({
        range: {
          bottom: rowSpan.last,
          left: columnSpan.first,
          right: columnSpan.last,
          top: rowSpan.first,
        },
        rect: {
          height: rowSpan.end - rowSpan.start,
          width: columnSpan.end - columnSpan.start,
          x: columnSpan.start,
          y: rowSpan.start,
        },
        shift: { x: columnSpan.shift, y: rowSpan.shift },
      })),
  );
}

/** Where a range is, as if everything was scrolled as its first cell. */
export function getRangeRect(
  { columns, frozen, headerWidth, rows, scrollLeft, scrollTop }: GridView,
  range: Range,
): Rect {
  return getRect(columns, rows, range, {
    x: headerWidth - (range.left < frozen.columns ? 0 : scrollLeft),
    y: HEADER_HEIGHT - (range.top < frozen.rows ? 0 : scrollTop),
  });
}

export function getRect(
  columns: Axis,
  rows: Axis,
  { bottom, left, right, top }: Range,
  shift: Pane['shift'],
): Rect {
  const x = columns.getOffset(left);
  const y = rows.getOffset(top);

  return {
    height: rows.getOffset(bottom + 1) - y,
    width: columns.getOffset(right + 1) - x,
    x: x + shift.x,
    y: y + shift.y,
  };
}

/** Scroll position that shows a cell with the smallest move. */
export function getScrollTo(
  view: GridView,
  { column, row }: Position,
): { left: number; top: number } {
  const {
    columns,
    frozen,
    frozenBottom,
    frozenRight,
    headerWidth,
    height,
    rows,
    scrollLeft,
    scrollTop,
    width,
  } = view;

  return {
    left:
      column < frozen.columns
        ? scrollLeft
        : getScrollOffset(
            scrollLeft,
            headerWidth + columns.getOffset(column),
            columns.getSize(column),
            frozenRight,
            width,
          ),
    top:
      row < frozen.rows
        ? scrollTop
        : getScrollOffset(
            scrollTop,
            HEADER_HEIGHT + rows.getOffset(row),
            rows.getSize(row),
            frozenBottom,
            height,
          ),
  };
}

function fit(axis: Axis, count: number, space: number): number {
  return axis.getOffset(count) > space * FROZEN_PART_MAX ? 0 : count;
}

function getColumnAt(
  { columns, frozenRight, headerWidth, scrollLeft, size }: GridView,
  x: number,
): number {
  const offset = x - headerWidth + (x < frozenRight ? 0 : scrollLeft);

  return Math.min(columns.getIndex(Math.max(offset, 0)), size.columns - 1);
}

function getRowAt(
  { frozenBottom, rows, scrollTop, size }: GridView,
  y: number,
): number {
  const offset = y - HEADER_HEIGHT + (y < frozenBottom ? 0 : scrollTop);

  return Math.min(rows.getIndex(Math.max(offset, 0)), size.rows - 1);
}

function getScrollOffset(
  scroll: number,
  start: number,
  size: number,
  visibleStart: number,
  visibleEnd: number,
): number {
  // The start of a cell larger than the grid is shown
  return Math.min(
    Math.max(scroll, start + size - visibleEnd),
    start - visibleStart,
  );
}
