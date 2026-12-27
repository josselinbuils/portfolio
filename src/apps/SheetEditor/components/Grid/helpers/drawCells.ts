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
import { type Border, type CellStyle } from '../../../types/CellStyle';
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
const RADIUS = 8;
/** Where the texts that slide come from. */
const SLIDE = 9;

export function drawCells(
  context: CanvasRenderingContext2D,
  view: GridView,
  pane: Pane,
  state: SheetState,
  effect: RecalculationEffect,
): void {
  const { sheet } = view;
  const contents: CellContent[] = [];
  const merges = sheet.merges.filter((merge) => intersects(merge, pane.range));
  const coveredCells = getCoveredCells(merges, pane.range);
  const bands = getBands(view, state);
  const isFilled = createFillFinder(view);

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
    drawGridLines(context, view, pane);
  }
  forEachVisibleCell(view, pane, (position, rect) => {
    if (!coveredCells.has(getCellKey(position))) {
      addContent(position, rect);
    }
  });
  for (const merge of merges) {
    const rect = getRect(view.columns, view.rows, merge, pane.shift);

    context.fillStyle = getBackground(getTopLeft(merge));
    context.fillRect(rect.x, rect.y, rect.width - 1, rect.height - 1);
    addContent(getTopLeft(merge), rect);
  }
  addOverflowingTexts();

  for (const content of contents) {
    const { shift = 0 } = effect.getMotion(content.position) ?? {};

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
    const { light = 0 } = effect.getMotion(position) ?? {};

    if (style.fill !== undefined) {
      // Also covers the lines of the cells before
      const left = position.column === 0 ? rect.x : rect.x - 1;
      const top = position.row === 0 ? rect.y : rect.y - 1;

      context.fillStyle = style.fill;
      context.beginPath();
      context.roundRect(
        left,
        top,
        rect.x + rect.width - left,
        rect.y + rect.height - top,
        getCorners(position, rect, style),
      );
      context.fill();
    }
    if (light > 0) {
      context.globalAlpha = light;
      fillPill(COLORS.recalculated, 1, rect.width - 3);
      context.globalAlpha = 1;
    }
    if (bar) {
      context.globalAlpha = 0.45;
      fillPill(bar.color, 3, (rect.width - 7) * bar.length);
      context.globalAlpha = 1;
    }

    function fillPill(color: string, margin: number, width: number) {
      const height = Math.max(rect.height - 1 - 2 * margin, 1);

      context.fillStyle = color;
      context.beginPath();
      context.roundRect(
        rect.x + margin,
        rect.y + margin,
        width,
        height,
        Math.min(RADIUS, height / 2, width / 2),
      );
      context.fill();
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
    drawMarks(context, view, position, rect);

    addText(position, rect, look);
  }

  /** Of a cell without any fill. */
  function getBackground(position: Position): string {
    return bands.some((band) => isInRange(band, position))
      ? COLORS.band
      : COLORS.sheet;
  }

  /** Rounds the corners of the areas that are filled, but not the ones of a border. */
  function getCorners(
    { column, row }: Position,
    { height, width }: Rect,
    { borderBottom, borderLeft, borderRight, borderTop }: CellStyle,
  ): number[] {
    const radius = Math.min(RADIUS, height / 2, width / 2);
    const { bottom, left, right, top } = findMerge(merges, {
      column,
      row,
    }) ?? { bottom: row, left: column, right: column, top: row };
    const isBottomFree = !isFilled(column, bottom + 1);
    const isLeftFree = !isFilled(left - 1, row);
    const isRightFree = !isFilled(right + 1, row);
    const isTopFree = !isFilled(column, top - 1);

    return [
      isTopFree && isLeftFree && !(borderTop && borderLeft),
      isTopFree && isRightFree && !(borderTop && borderRight),
      isBottomFree && isRightFree && !(borderBottom && borderRight),
      isBottomFree && isLeftFree && !(borderBottom && borderLeft),
    ].map((isRound) => (isRound ? radius : 0));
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

/** Remembers which cells have a color, as their neighbours also ask for it. */
function createFillFinder({
  sheet,
  workbook,
}: GridView): (column: number, row: number) => boolean {
  const results = new Map<number, boolean>();

  return (column, row) => {
    if (column < 0 || row < 0) {
      return false;
    }
    const position = { column, row };
    const key = getCellKey(position);
    let result = results.get(key);

    if (result === undefined) {
      result = getLook(workbook, sheet, position).style.fill !== undefined;
      results.set(key, result);
    }
    return result;
  };
}

function drawBorder(
  context: CanvasRenderingContext2D,
  { color, kind, width }: Border,
  x: number,
  y: number,
  length: number,
  isHorizontal: boolean,
): void {
  // Over the grid line, which is the last pixel of the cell before
  const start = (isHorizontal ? y : x) - 1 - Math.floor((width - 1) / 2);
  const offsets = kind === 'double' ? [-1, 1] : [0];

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
        isHorizontal ? x - 1 : middle,
        isHorizontal ? middle : y - 1,
      );
      context.lineTo(
        isHorizontal ? x + length : middle,
        isHorizontal ? middle : y + length,
      );
      context.stroke();
      context.setLineDash([]);
    } else {
      const thickness = kind === 'double' ? 1 : width;

      context.fillStyle = color;
      context.fillRect(
        isHorizontal ? x - 1 : start + offset,
        isHorizontal ? start + offset : y - 1,
        isHorizontal ? length + 1 : thickness,
        isHorizontal ? thickness : length + 1,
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
      drawBorder(context, borderTop, x, y, width, true);
    }
    if (borderLeft && (!merge || merge.left === column)) {
      drawBorder(context, borderLeft, x, y, height, false);
    }
    if (borderBottom && (!merge || merge.bottom === row)) {
      drawBorder(context, borderBottom, x, y + height, width, true);
    }
    if (borderRight && (!merge || merge.right === column)) {
      drawBorder(context, borderRight, x + width, y, height, false);
    }
  });
}

function drawGridLines(
  context: CanvasRenderingContext2D,
  { columns, rows }: GridView,
  { range, rect, shift }: Pane,
): void {
  context.fillStyle = COLORS.gridLine;

  for (let column = range.left; column <= range.right; column++) {
    const x = columns.getOffset(column + 1) + shift.x - 1;
    context.fillRect(x, rect.y, 1, rect.height);
  }
  for (let row = range.top; row <= range.bottom; row++) {
    const y = rows.getOffset(row + 1) + shift.y - 1;
    context.fillRect(rect.x, y, rect.width, 1);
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
