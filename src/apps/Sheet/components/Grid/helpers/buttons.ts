import { getFilterAt, getFilters } from '../../../store/utils/filters';
import {
  createRange,
  findMerge,
  getTopLeft,
  isSamePosition,
} from '../../../store/utils/ranges';
import { type Position } from '../../../types/Workbook';
import { COLORS } from './colors';
import {
  getRangeRect,
  getRect,
  type GridView,
  type Pane,
  type Rect,
} from './view';

const BUTTON_SIZE = 18;
const RADIUS = 5;

/** The buttons of the filters, on the headers of their lists. */
export function drawFilterButtons(
  context: CanvasRenderingContext2D,
  view: GridView,
  { range: shown, shift }: Pane,
): void {
  const { columns, rows, sheet, workbook } = view;

  for (const { columns: filterColumns, range } of getFilters(
    sheet,
    workbook.tables,
  )) {
    if (range.top < shown.top || range.top > shown.bottom) {
      continue;
    }
    for (
      let column = Math.max(range.left, shown.left);
      column <= Math.min(range.right, shown.right);
      column++
    ) {
      const position = { column, row: range.top };
      const merge = findMerge(sheet.merges, position);
      const { criterion, hasNoButton } =
        filterColumns.get(column - range.left) ?? {};
      const rect = getButtonRect(
        getRect(columns, rows, merge ?? createRange(position), shift),
      );

      if (
        !hasNoButton &&
        rect.width > 0 &&
        (!merge || isSamePosition(getTopLeft(merge), position))
      ) {
        drawFilterButton(context, rect, criterion !== undefined);
      }
    }
  }
}

/** Header whose button is at a point of the grid. */
export function getButtonAt(
  view: GridView,
  position: Position,
  x: number,
): Position | undefined {
  const { sheet, workbook } = view;
  const merge = findMerge(sheet.merges, position);
  const cell = merge ? getTopLeft(merge) : position;

  // Its whole height, for the fingers
  return getFilterAt(workbook, sheet, cell) &&
    x >= getButtonRect(getRangeRect(view, merge ?? createRange(cell))).x
    ? cell
    : undefined;
}

/** In the last corner of a cell. */
export function getButtonRect({ height, width, x, y }: Rect): Rect {
  // Without the line of the grid
  const size = Math.max(Math.min(BUTTON_SIZE, height - 2, width - 2), 0);

  return {
    height: size,
    width: size,
    x: x + width - size - 2,
    y: y + height - size - 2,
  };
}

function drawFilterButton(
  context: CanvasRenderingContext2D,
  { height, width, x, y }: Rect,
  isActive: boolean,
): void {
  const unit = width / BUTTON_SIZE;
  // A funnel, or only an arrow
  const points = isActive
    ? [
        [4, 5],
        [14, 5],
        [10.4, 9.4],
        [10.4, 14],
        [7.6, 12.4],
        [7.6, 9.4],
      ]
    : [
        [5, 7],
        [13, 7],
        [9, 12],
      ];

  context.fillStyle = isActive ? COLORS.accent : COLORS.button;
  context.beginPath();
  context.roundRect(x, y, width, height, RADIUS * unit);
  context.fill();
  context.fillStyle = isActive ? COLORS.sheet : COLORS.accent;
  context.beginPath();

  for (const [pointX, pointY] of points) {
    context.lineTo(x + pointX * unit, y + pointY * unit);
  }
  context.fill();
}
