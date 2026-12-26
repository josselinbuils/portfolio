import { getColumnName } from '../../../formulas/addresses';
import { getSelection } from '../../../store/documentActions';
import { type SheetState } from '../../../store/useSheetStore';
import { isWholeColumns, isWholeRows } from '../../../store/utils/ranges';
import { COLORS } from './colors';
import { getPanes, type GridView, HEADER_HEIGHT } from './view';

const FONT = '12px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const HIDDEN_MARK_WIDTH = 2;

/** Letters of the columns and numbers of the rows. */
export function drawHeaders(
  context: CanvasRenderingContext2D,
  view: GridView,
  state: SheetState,
): void {
  const { columns, headerWidth, height, rows, width } = view;
  const { ranges } = getSelection(state);
  const panes = getPanes(view);

  context.font = FONT;
  context.textAlign = 'center';
  context.fillStyle = COLORS.headerFill;
  context.fillRect(0, 0, width, HEADER_HEIGHT);
  context.fillRect(0, 0, headerWidth, height);

  for (const { range, rect, shift } of panes) {
    // Each line is in two panes when the other axis has a frozen part
    if (rect.y === HEADER_HEIGHT) {
      context.save();
      context.beginPath();
      context.rect(rect.x, 0, rect.width, HEADER_HEIGHT);
      context.clip();

      for (let column = range.left; column <= range.right; column++) {
        const size = columns.getSize(column);

        if (size > 0) {
          const x = columns.getOffset(column) + shift.x;
          const selected = ranges.filter(
            ({ left, right }) => column >= left && column <= right,
          );

          drawCell(
            { height: HEADER_HEIGHT, width: size, x, y: 0 },
            getColumnName(column),
            selected.length > 0,
            selected.some(isWholeColumns),
          );
          if (column > 0 && columns.getSize(column - 1) === 0) {
            context.fillStyle = COLORS.frozenLine;
            context.fillRect(x - 1, 0, HIDDEN_MARK_WIDTH, HEADER_HEIGHT);
          }
        }
      }
      context.restore();
    }
    if (rect.x === headerWidth) {
      context.save();
      context.beginPath();
      context.rect(0, rect.y, headerWidth, rect.height);
      context.clip();

      for (let row = range.top; row <= range.bottom; row++) {
        const size = rows.getSize(row);

        if (size > 0) {
          const y = rows.getOffset(row) + shift.y;
          const selected = ranges.filter(
            ({ bottom, top }) => row >= top && row <= bottom,
          );

          drawCell(
            { height: size, width: headerWidth, x: 0, y },
            String(row + 1),
            selected.length > 0,
            selected.some(isWholeRows),
          );
          if (row > 0 && rows.getSize(row - 1) === 0) {
            context.fillStyle = COLORS.frozenLine;
            context.fillRect(0, y - 1, headerWidth, HIDDEN_MARK_WIDTH);
          }
        }
      }
      context.restore();
    }
  }
  context.fillStyle = COLORS.headerFill;
  context.fillRect(0, 0, headerWidth, HEADER_HEIGHT);
  context.fillStyle = COLORS.headerLine;
  context.fillRect(0, HEADER_HEIGHT - 1, width, 1);
  context.fillRect(headerWidth - 1, 0, 1, height);

  function drawCell(
    rect: { height: number; width: number; x: number; y: number },
    text: string,
    isActive: boolean,
    isWhole: boolean,
  ) {
    if (isActive) {
      context.fillStyle = isWhole ? COLORS.accent : COLORS.headerActiveFill;
      context.fillRect(rect.x, rect.y, rect.width, rect.height);
    }
    context.fillStyle = COLORS.headerLine;
    context.fillRect(rect.x + rect.width - 1, rect.y, 1, rect.height);
    context.fillRect(rect.x, rect.y + rect.height - 1, rect.width, 1);

    // The number of a row too low to show it is left out
    if (rect.height >= 10) {
      context.fillStyle = isActive
        ? isWhole
          ? COLORS.sheet
          : COLORS.accent
        : COLORS.headerText;
      context.fillText(
        text,
        rect.x + (rect.width - 1) / 2,
        Math.round(rect.y + rect.height / 2 + 4),
      );
    }
  }
}
