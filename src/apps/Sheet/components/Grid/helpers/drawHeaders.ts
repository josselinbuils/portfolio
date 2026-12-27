import { getColumnName } from '../../../formulas/addresses';
import { getSelection } from '../../../store/documentActions';
import { type SheetState } from '../../../store/useSheetStore';
import { COLORS } from './colors';
import {
  getPanes,
  type GridView,
  HEADER_HEIGHT,
  type Pane,
  type Rect,
} from './view';

const COLUMN_PILL_HEIGHT = 22;
const FONT = '14px Fredoka, system-ui, sans-serif';
const HIDDEN_MARK_WIDTH = 2;
const ROW_PILL_HEIGHT_MAX = 20;
const ROW_PILL_MARGIN = 8;

/** Letters of the columns and numbers of the rows. */
export function drawHeaders(
  context: CanvasRenderingContext2D,
  view: GridView,
  state: SheetState,
): void {
  const { columns, headerWidth, height, line, rows, width } = view;
  const { columnHeaders } = COLORS;
  const { ranges } = getSelection(state);
  const pillTop = (HEADER_HEIGHT - COLUMN_PILL_HEIGHT) / 2;

  context.font = FONT;
  context.textAlign = 'center';
  context.fillStyle = COLORS.sheet;
  // Up to the lines of the first cells
  context.fillRect(0, 0, width, HEADER_HEIGHT - line);
  context.fillRect(0, 0, headerWidth - line, height);

  for (const pane of getPanes(view)) {
    // Each line is in two panes when the other axis has a frozen part
    if (pane.rect.y === HEADER_HEIGHT) {
      drawColumns(pane);
    }
    if (pane.rect.x === headerWidth) {
      drawRows(pane);
    }
  }

  function drawColumns({ range, rect, shift }: Pane) {
    context.save();
    context.beginPath();
    context.rect(rect.x, 0, rect.width, HEADER_HEIGHT);
    context.clip();

    for (let column = range.left; column <= range.right; column++) {
      const size = columns.getSize(column);

      if (size > 0) {
        const x = columns.getOffset(column) + shift.x;
        const isActive = ranges.some(
          ({ left, right }) => column >= left && column <= right,
        );

        drawPill(
          {
            height: COLUMN_PILL_HEIGHT,
            width: Math.max(size - 4, 1),
            x: x + 1.5,
            y: pillTop,
          },
          getColumnName(column),
          isActive
            ? COLORS.accent
            : columnHeaders[column % columnHeaders.length],
          isActive ? COLORS.sheet : COLORS.headerText,
        );
        if (column > 0 && columns.getSize(column - 1) === 0) {
          context.fillStyle = COLORS.accent;
          context.fillRect(
            x - 1,
            pillTop,
            HIDDEN_MARK_WIDTH,
            COLUMN_PILL_HEIGHT,
          );
        }
      }
    }
    context.restore();
  }

  function drawPill(
    { height: pillHeight, width: pillWidth, x, y }: Rect,
    text: string,
    fill: string,
    color: string,
  ) {
    context.fillStyle = fill;
    context.beginPath();
    context.roundRect(
      x,
      y,
      pillWidth,
      pillHeight,
      Math.min(pillHeight, pillWidth) / 2,
    );
    context.fill();

    // The number of a row too low to show it is left out
    if (pillHeight >= 9) {
      context.fillStyle = color;
      context.fillText(
        text,
        x + pillWidth / 2,
        Math.round(y + pillHeight / 2 + 5),
      );
    }
  }

  function drawRows({ range, rect, shift }: Pane) {
    context.save();
    context.beginPath();
    context.rect(0, rect.y, headerWidth, rect.height);
    context.clip();

    for (let row = range.top; row <= range.bottom; row++) {
      const size = rows.getSize(row);

      if (size > 0) {
        const y = rows.getOffset(row) + shift.y;
        const isActive = ranges.some(
          ({ bottom, top }) => row >= top && row <= bottom,
        );
        const pillHeight = Math.min(Math.max(size - 2, 1), ROW_PILL_HEIGHT_MAX);

        drawPill(
          {
            height: pillHeight,
            width: headerWidth - 2 * ROW_PILL_MARGIN,
            x: ROW_PILL_MARGIN,
            y: y + (size - 1 - pillHeight) / 2,
          },
          String(row + 1),
          isActive ? COLORS.accent : COLORS.sheet,
          isActive ? COLORS.sheet : COLORS.rowNumber,
        );
        if (row > 0 && rows.getSize(row - 1) === 0) {
          context.fillStyle = COLORS.accent;
          context.fillRect(
            ROW_PILL_MARGIN,
            y - 1,
            headerWidth - 2 * ROW_PILL_MARGIN,
            HIDDEN_MARK_WIDTH,
          );
        }
      }
    }
    context.restore();
  }
}
