import { COLUMNS_MAX, getAddress } from '../../../formulas/addresses';
import { isOutdated } from '../../../store/calculator';
import { getSelection } from '../../../store/documentActions';
import { getDisplay } from '../../../store/getDisplay';
import { getLook, type Look } from '../../../store/getLook';
import { type SheetState } from '../../../store/useSheetStore';
import { getCell } from '../../../store/utils/cells';
import {
  createRange,
  findMerge,
  getTopLeft,
  intersectRanges,
  intersects,
  isInRange,
} from '../../../store/utils/ranges';
import {
  CELL_PADDING,
  getFontSize,
  getLineHeight,
} from '../../../store/utils/text';
import { type Border } from '../../../types/CellStyle';
import { type Position, type Range } from '../../../types/Workbook';
import { COLORS } from './colors';
import { drawIcon } from './drawIcon';
import { type CellContent, drawText, getTextTop } from './drawText';
import { type RecalculationEffect } from './RecalculationEffect';
import {
  getCellKey,
  getRect,
  type GridView,
  type Pane,
  type Rect,
} from './view';

/** How far a text can come from out of the grid. */
const OVERFLOW_COLUMNS = 30;

const MARK_SIZE = 6;
/** Where the texts that slide come from. */
const SLIDE = 9;

/** Only the cells, as they are printed, without the state of the app. */
export function drawCells(
  context: CanvasRenderingContext2D,
  view: GridView,
  pane: Pane,
  state?: SheetState,
  effect?: RecalculationEffect,
): void {
  const { line, sheet } = view;
  const contents: CellContent[] = [];
  const merges = sheet.merges.filter((merge) => intersects(merge, pane.range));
  const coveredCells = getCoveredCells(merges, pane.range);
  const bands = state ? getBands(view, state) : [];

  context.fillStyle = COLORS.band;

  for (const band of bands) {
    const { height, width, x, y } = getRect(
      view.columns,
      view.rows,
      band,
      pane.shift,
    );

    context.fillRect(x, y, width, height);
  }

  if (sheet.hasGridLines) {
    drawGridLines(
      context,
      view,
      pane,
      state ? COLORS.gridLine : COLORS.printedGridLine,
    );
  }
  forEachVisibleCell(view, pane, (position, rect) => {
    if (!coveredCells.has(getCellKey(position))) {
      addContent(position, rect);
    }
  });
  for (const merge of merges) {
    const rect = getRect(view.columns, view.rows, merge, pane.shift);

    context.fillStyle = getBackground(getTopLeft(merge));
    context.fillRect(rect.x, rect.y, rect.width - line, rect.height - line);
    addContent(getTopLeft(merge), rect);
  }
  addOverflowingTexts();

  for (const content of contents) {
    const { shift = 0 } = effect?.getMotion(content.position) ?? {};

    context.globalAlpha = 1 - shift;
    context.translate(0, shift * SLIDE);
    drawText(context, view, pane, content, coveredCells, getBackground);
    context.translate(0, -shift * SLIDE);
  }
  context.globalAlpha = 1;
  drawBorders(context, view, pane, merges);

  function addContent(position: Position, rect: Rect) {
    const look = getLook(view.workbook, sheet, position);
    const { bar, icon, style } = look;
    const { light = 0 } = effect?.getMotion(position) ?? {};

    if (style.fill !== undefined) {
      // Also covers the lines of the cells before
      const left = position.column === 0 ? rect.x : rect.x - line;
      const top = position.row === 0 ? rect.y : rect.y - line;

      context.fillStyle = style.fill;
      context.fillRect(
        left,
        top,
        rect.x + rect.width - left,
        rect.y + rect.height - top,
      );
    }
    if (light > 0) {
      context.globalAlpha = light;
      fillBar(COLORS.recalculated, 1, rect.width - 3);
      context.globalAlpha = 1;
    }
    if (bar) {
      context.globalAlpha = 0.45;
      fillBar(bar.color, 3, (rect.width - 7) * bar.length);
      context.globalAlpha = 1;
    }

    function fillBar(color: string, margin: number, width: number) {
      context.fillStyle = color;
      context.fillRect(
        rect.x + margin,
        rect.y + margin,
        width,
        Math.max(rect.height - 1 - 2 * margin, 1),
      );
    }
    if (icon) {
      const size = Math.min(getFontSize(style) + 1, rect.height - 3);
      const lineTop = getTextTop(style, rect, getLineHeight(style));

      drawIcon(
        context,
        icon,
        rect.x + CELL_PADDING,
        Math.round(lineTop + (getLineHeight(style) - size) / 2),
        size,
      );
    }
    if (state) {
      drawMarks(context, view, position, rect);
    }

    addText(position, rect, look);
  }

  /** Of a cell without any fill. */
  function getBackground(position: Position): string {
    return bands.some((band) => isInRange(band, position))
      ? COLORS.band
      : COLORS.sheet;
  }

  function addText(
    position: Position,
    rect: Rect,
    { hidesValue, style }: Look,
  ) {
    const display = getDisplay(view.workbook, sheet, position, style.format);

    if (display.text !== '' && !hidesValue) {
      contents.push({ display, position, rect, style });
    }
  }

  /** The ones of the cells around the pane. */
  function addOverflowingTexts() {
    const { bottom, left, right, top } = pane.range;

    for (let row = top; row <= bottom; row++) {
      if (!sheet.rows.get(row)?.cells.size || view.rows.getSize(row) === 0) {
        continue;
      }
      for (const step of [-1, 1]) {
        const start = step < 0 ? left - 1 : right + 1;

        for (let count = 0; count < OVERFLOW_COLUMNS; count++) {
          const position = { column: start + count * step, row };

          if (position.column < 0 || position.column >= COLUMNS_MAX) {
            break;
          }
          if (getCell(sheet, position)) {
            addText(
              position,
              getRect(
                view.columns,
                view.rows,
                createRange(position),
                pane.shift,
              ),
              getLook(view.workbook, sheet, position),
            );
            break;
          }
        }
      }
    }
  }
}

function drawBorder(
  context: CanvasRenderingContext2D,
  { line }: GridView,
  { color, kind, width: lineCount }: Border,
  x: number,
  y: number,
  length: number,
  isHorizontal: boolean,
): void {
  const width = lineCount * line;
  // Over the grid line, which is at the end of the cell before
  const start =
    (isHorizontal ? y : x) - line * (1 + Math.floor((lineCount - 1) / 2));
  const offsets = kind === 'double' ? [-line, line] : [0];

  for (const offset of offsets) {
    if (kind === 'dashed' || kind === 'dotted') {
      const middle = start + width / 2;

      context.beginPath();
      context.strokeStyle = color;
      context.lineWidth = width;
      context.setLineDash(
        kind === 'dashed' ? [3 * width + 1, 2 * width] : [width, width],
      );
      context.moveTo(
        isHorizontal ? x - line : middle,
        isHorizontal ? middle : y - line,
      );
      context.lineTo(
        isHorizontal ? x + length : middle,
        isHorizontal ? middle : y + length,
      );
      context.stroke();
      context.setLineDash([]);
    } else {
      const thickness = kind === 'double' ? line : width;

      context.fillStyle = color;
      context.fillRect(
        isHorizontal ? x - line : start + offset,
        isHorizontal ? start + offset : y - line,
        isHorizontal ? length + line : thickness,
        isHorizontal ? thickness : length + line,
      );
    }
  }
}

function drawBorders(
  context: CanvasRenderingContext2D,
  view: GridView,
  pane: Pane,
  merges: readonly Range[],
): void {
  const { sheet, workbook } = view;

  forEachVisibleCell(view, pane, (position, rect) => {
    const { borderBottom, borderLeft, borderRight, borderTop } = getLook(
      workbook,
      sheet,
      position,
    ).style;

    if (!borderBottom && !borderLeft && !borderRight && !borderTop) {
      return;
    }
    const { column, row } = position;
    const { height, width, x, y } = rect;
    const merge = merges.find(
      ({ bottom, left, right, top }) =>
        column >= left && column <= right && row >= top && row <= bottom,
    );

    // Nothing is drawn inside a merge
    if (borderTop && (!merge || merge.top === row)) {
      drawBorder(context, view, borderTop, x, y, width, true);
    }
    if (borderLeft && (!merge || merge.left === column)) {
      drawBorder(context, view, borderLeft, x, y, height, false);
    }
    if (borderBottom && (!merge || merge.bottom === row)) {
      drawBorder(context, view, borderBottom, x, y + height, width, true);
    }
    if (borderRight && (!merge || merge.right === column)) {
      drawBorder(context, view, borderRight, x + width, y, height, false);
    }
  });
}

function drawGridLines(
  context: CanvasRenderingContext2D,
  { columns, line, rows }: GridView,
  { range, rect, shift }: Pane,
  color: string,
): void {
  context.fillStyle = color;
  // The cells only have the lines of their other sides
  context.fillRect(rect.x - line, rect.y - line, rect.width + line, line);
  context.fillRect(rect.x - line, rect.y - line, line, rect.height + line);

  for (let column = range.left; column <= range.right; column++) {
    const x = columns.getOffset(column + 1) + shift.x - line;
    context.fillRect(x, rect.y, line, rect.height);
  }
  for (let row = range.top; row <= range.bottom; row++) {
    const y = rows.getOffset(row + 1) + shift.y - line;
    context.fillRect(rect.x, y, rect.width, line);
  }
}

/** Small corners on the cells that have a comment, or a value that may be old. */
function drawMarks(
  context: CanvasRenderingContext2D,
  { sheet }: GridView,
  position: Position,
  { height, width, x, y }: Rect,
): void {
  const right = x + width - 1;

  if (sheet.comments.size > 0 && sheet.comments.has(getAddress(position))) {
    drawCorner(
      right,
      y,
      right - MARK_SIZE,
      y,
      right,
      y + MARK_SIZE,
      COLORS.comment,
    );
  }
  if (
    getCell(sheet, position)?.formula !== undefined &&
    isOutdated(sheet.id, position)
  ) {
    const bottom = y + height - 1;
    drawCorner(
      x,
      bottom,
      x + MARK_SIZE,
      bottom,
      x,
      bottom - MARK_SIZE,
      COLORS.outdated,
    );
  }

  function drawCorner(
    ...[x0, y0, x1, y1, x2, y2, color]: [
      number,
      number,
      number,
      number,
      number,
      number,
      string,
    ]
  ) {
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(x0, y0);
    context.lineTo(x1, y1);
    context.lineTo(x2, y2);
    context.fill();
  }
}

function forEachVisibleCell(
  { columns, rows }: GridView,
  { range, shift }: Pane,
  callback: (position: Position, rect: Rect) => void,
): void {
  const offsets: { column: number; width: number; x: number }[] = [];

  for (let column = range.left; column <= range.right; column++) {
    const width = columns.getSize(column);

    if (width > 0) {
      offsets.push({ column, width, x: columns.getOffset(column) + shift.x });
    }
  }
  for (let row = range.top; row <= range.bottom; row++) {
    const height = rows.getSize(row);

    if (height > 0) {
      const y = rows.getOffset(row) + shift.y;

      for (const { column, width, x } of offsets) {
        callback({ column, row }, { height, width, x, y });
      }
    }
  }
}

/** The cells between the headers and the active one. */
function getBands({ sheet }: GridView, state: SheetState): Range[] {
  const { active } = getSelection(state);
  const { bottom, left, right, top } =
    findMerge(sheet.merges, active) ?? createRange(active);

  return [
    { bottom, left: 0, right: left - 1, top },
    { bottom: top - 1, left, right, top: 0 },
  ];
}

function getCoveredCells(
  merges: readonly Range[],
  visibleRange: Range,
): Set<number> {
  const keys = new Set<number>();

  for (const merge of merges) {
    const range = intersectRanges(merge, visibleRange);

    for (let row = range?.top ?? 0; row <= (range?.bottom ?? -1); row++) {
      for (
        let column = range?.left ?? 0;
        column <= (range?.right ?? -1);
        column++
      ) {
        keys.add(getCellKey({ column, row }));
      }
    }
  }
  return keys;
}
