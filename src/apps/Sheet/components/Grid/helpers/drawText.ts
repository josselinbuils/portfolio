import { COLUMNS_MAX } from '../../../formulas/addresses';
import { type Display, getDisplay } from '../../../store/getDisplay';
import { getLook } from '../../../store/getLook';
import { getTopLeft, isSamePosition } from '../../../store/utils/ranges';
import {
  CELL_PADDING,
  getAngle,
  getFont,
  getFontSize,
  getIndentWidth,
  getLineHeight,
  getTurnedSize,
  STACKED_ROTATION,
  wrapText,
} from '../../../store/utils/text';
import { type CellStyle } from '../../../types/CellStyle';
import { type Position } from '../../../types/Workbook';
import { COLORS } from './colors';
import { getCellKey, type GridView, type Pane, type Rect } from './view';

export type CellContent = {
  display: Display;
  position: Position;
  rect: Rect;
  style: CellStyle;
};

const lines = new WeakMap<
  Display,
  { font: string; lines: string[]; width: number }
>();

const widths = new WeakMap<Display, { font: string; width: number }>();

export function drawText(
  context: CanvasRenderingContext2D,
  view: GridView,
  pane: Pane,
  content: CellContent,
  coveredCells: ReadonlySet<number>,
  getBackground: (position: Position) => string,
): void {
  const { display, position, rect, style } = content;
  const { value } = display;
  const isText = typeof value === 'string';
  const isStacked = style.rotation === STACKED_ROTATION;

  if (style.rotation && !isStacked) {
    drawTurnedText(context, pane, content);
    return;
  }
  const horizontal = isStacked ? 'center' : getHorizontal(style, value);
  const font = getFont(style);
  const indent = getIndentWidth(style);
  const room = rect.width - 2 * CELL_PADDING - indent - 1;

  if (context.font !== font) {
    context.font = font;
  }
  const textLines = isStacked
    ? Array.from(display.text)
    : isText && style.isWrapped
      ? getLines(context, display, font, room)
      : [display.text.replaceAll(/\r?\n/g, ' ')];
  let width = Math.max(
    ...(textLines.length === 1 && !style.isWrapped
      ? [getWidth(context, display, textLines[0], font)]
      : textLines.map((line) => context.measureText(line).width)),
  );

  let padding = CELL_PADDING;

  if (typeof value === 'number' && width > room) {
    const digitWidth = context.measureText('0').width;
    const shortText = getDisplay(
      view.workbook,
      view.sheet,
      position,
      style.format,
      Math.floor(room / digitWidth),
    ).text;

    if (
      style.format === 'General' &&
      context.measureText(shortText).width <= room + 1
    ) {
      textLines[0] = shortText;
    } else if (width <= room + 2 * CELL_PADDING) {
      padding += (room - width) / 2;
    } else {
      textLines[0] = '#'.repeat(Math.max(Math.floor(room / digitWidth), 1));
    }
    ({ width } = context.measureText(textLines[0]));
  }
  let { width: clipWidth, x: clipX } = rect;

  // A text goes over the empty cells beside its own one
  if (
    width > room &&
    isText &&
    !style.isWrapped &&
    !isMerged(rect, view, position)
  ) {
    const excess = width - room;
    const right =
      horizontal === 'left' ? excess : horizontal === 'center' ? excess / 2 : 0;
    const left =
      horizontal === 'right'
        ? excess
        : horizontal === 'center'
          ? excess / 2
          : 0;
    const rightRoom = getEmptyWidth(view, position, right, 1, coveredCells);
    const leftRoom = getEmptyWidth(view, position, left, -1, coveredCells);

    clipX -= leftRoom;
    clipWidth += leftRoom + rightRoom;

    if (view.sheet.hasGridLines) {
      eraseGridLines(
        context,
        view,
        pane,
        position,
        rect,
        clipX,
        clipWidth,
        { left, right },
        getBackground,
      );
    }
  }
  const lineHeight = getLineHeight(style);
  const height = lineHeight * textLines.length;
  const mustClip = width > clipWidth - 2 * padding || height > rect.height;

  if (mustClip) {
    context.save();
    context.beginPath();
    context.rect(clipX, rect.y, clipWidth - 1, rect.height - 1);
    context.clip();
  }
  context.fillStyle = display.color ?? style.color ?? COLORS.text;
  context.textAlign = horizontal;

  const x =
    horizontal === 'left'
      ? rect.x + padding + indent
      : horizontal === 'right'
        ? rect.x + rect.width - 1 - padding - indent
        : rect.x + (rect.width - 1) / 2;
  const top = getTextTop(style, rect, height);
  const fontSize = getFontSize(style);

  textLines.forEach((line, index) => {
    const baseline = Math.round(
      top + index * lineHeight + (lineHeight + fontSize * 0.7) / 2,
    );
    context.fillText(line, x, baseline);

    if (style.isUnderlined || style.isStruck) {
      const lineWidth = context.measureText(line).width;
      const lineX =
        horizontal === 'left'
          ? x
          : horizontal === 'right'
            ? x - lineWidth
            : x - lineWidth / 2;
      const thickness = Math.max(Math.round(fontSize / 14), 1);

      if (style.isUnderlined) {
        context.fillRect(lineX, baseline + 2, lineWidth, thickness);
      }
      if (style.isStruck) {
        context.fillRect(
          lineX,
          Math.round(baseline - fontSize * 0.28),
          lineWidth,
          thickness,
        );
      }
    }
  });
  if (mustClip) {
    context.restore();
  }
}

/** Where the lines of a cell start, for their height. */
export function getTextTop(
  { vertical }: CellStyle,
  rect: Rect,
  height: number,
): number {
  return vertical === 'top'
    ? rect.y + 1
    : vertical === 'middle'
      ? rect.y + (rect.height - height) / 2
      : rect.y + rect.height - 1 - height;
}

/** A slanted text goes over the next cells. */
function drawTurnedText(
  context: CanvasRenderingContext2D,
  { rect: { width: paneWidth } }: Pane,
  { display, rect, style }: CellContent,
): void {
  const { rotation = 0 } = style;
  const isVertical = rotation === 90 || rotation === 180;
  const font = getFont(style);
  const horizontal = getHorizontal(style, display.value);

  context.save();
  context.beginPath();
  context.rect(
    rect.x,
    rect.y,
    isVertical ? rect.width - 1 : paneWidth,
    rect.height - 1,
  );
  context.clip();
  context.font = font;

  const lineHeight = getLineHeight(style);
  const textLines =
    isVertical && style.isWrapped
      ? getLines(context, display, font, rect.height - 2 * CELL_PADDING)
      : [display.text];
  const { height, width } = getTurnedSize(
    style,
    Math.max(...textLines.map((line) => context.measureText(line).width)),
    lineHeight * textLines.length,
  );
  const x =
    horizontal === 'left'
      ? rect.x + CELL_PADDING + width / 2
      : horizontal === 'right'
        ? rect.x + rect.width - 1 - CELL_PADDING - width / 2
        : rect.x + (rect.width - 1) / 2;

  context.translate(x, getTextTop(style, rect, height) + height / 2);
  context.rotate(getAngle(rotation));
  context.fillStyle = display.color ?? style.color ?? COLORS.text;
  context.textAlign = 'center';
  textLines.forEach((line, index) => {
    const y = (index - (textLines.length - 1) / 2) * lineHeight;

    context.fillText(line, 0, y + getFontSize(style) * 0.35);
  });
  context.restore();
}

/** The ones between the cells that a text covers. */
function eraseGridLines(
  context: CanvasRenderingContext2D,
  { columns, line, sheet, workbook }: GridView,
  { shift }: Pane,
  { column, row }: Position,
  rect: Rect,
  clipX: number,
  clipWidth: number,
  excess: { left: number; right: number },
  getBackground: (position: Position) => string,
): void {
  const start = Math.max(rect.x - excess.left, clipX);
  const end = Math.min(rect.x + rect.width + excess.right, clipX + clipWidth);

  for (const step of [-1, 1]) {
    for (
      let index = step > 0 ? column : column - 1;
      index >= 0 && index < COLUMNS_MAX;
      index += step
    ) {
      const x = columns.getOffset(index + 1) + shift.x - line;

      if (x <= start || x >= end - line) {
        break;
      }
      const isFilled = [index, index + 1].some(
        (neighbour) =>
          getLook(workbook, sheet, { column: neighbour, row }).style.fill !==
          undefined,
      );

      if (!isFilled) {
        context.fillStyle = getBackground({ column: index, row });
        context.fillRect(x, rect.y, line, rect.height - line);
      }
    }
  }
}

/** Width of the empty cells beside a cell, as far as needed. */
function getEmptyWidth(
  { columns, sheet, workbook }: GridView,
  { column, row }: Position,
  neededWidth: number,
  step: -1 | 1,
  coveredCells: ReadonlySet<number>,
): number {
  let width = 0;

  for (
    let index = column + step;
    width < neededWidth && index >= 0 && index < COLUMNS_MAX;
    index += step
  ) {
    const position = { column: index, row };

    if (
      coveredCells.has(getCellKey(position)) ||
      getDisplay(workbook, sheet, position).text !== ''
    ) {
      break;
    }
    width += columns.getSize(index);
  }
  return width;
}

function getHorizontal(
  { horizontal }: CellStyle,
  value: Display['value'],
): 'center' | 'left' | 'right' {
  return (
    horizontal ??
    (typeof value === 'string'
      ? 'left'
      : typeof value === 'number'
        ? 'right'
        : 'center')
  );
}

function getLines(
  context: CanvasRenderingContext2D,
  display: Display,
  font: string,
  width: number,
): string[] {
  const lastLines = lines.get(display);

  if (lastLines?.font === font && lastLines.width === width) {
    return lastLines.lines;
  }
  const newLines = wrapText(
    display.text,
    width,
    (text) => context.measureText(text).width,
  );
  lines.set(display, { font, lines: newLines, width });

  return newLines;
}

function getWidth(
  context: CanvasRenderingContext2D,
  display: Display,
  text: string,
  font: string,
): number {
  const lastWidth = widths.get(display);

  if (lastWidth?.font === font) {
    return lastWidth.width;
  }
  const { width } = context.measureText(text);
  widths.set(display, { font, width });

  return width;
}

function isMerged(
  { width }: Rect,
  { columns, sheet }: GridView,
  position: Position,
): boolean {
  return (
    width !== columns.getSize(position.column) ||
    sheet.merges.some((merge) => isSamePosition(getTopLeft(merge), position))
  );
}
