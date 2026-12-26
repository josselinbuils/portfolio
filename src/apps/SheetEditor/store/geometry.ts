import { type CellStyle } from '../types/CellStyle';
import {
  type Column,
  type Position,
  type Row,
  type Sheet,
  type Workbook,
} from '../types/Workbook';
import { getDisplay } from './getDisplay';
import { type Axis, createAxis } from './utils/axis';
import { getCell, getStyleIndex, getUsedRange } from './utils/cells';
import { findMerge } from './utils/ranges';
import {
  CELL_PADDING,
  getFont,
  getIndentWidth,
  getLineHeight,
  getTextWidth,
  getTurnedSize,
  STACKED_ROTATION,
  wrapText,
} from './utils/text';

export type Geometry = { columns: Axis; rows: Axis };

const MIN_COLUMN_WIDTH = 20;

const geometries = new WeakMap<Sheet, Geometry>();
/** Of the rows without a height of their own, which depends on the widths of the columns. */
const autoHeights = new WeakMap<Sheet['columns'], WeakMap<Row, number>>();

/** Width of a column that shows all the text of one of its cells, 0 if it is empty. */
export function getContentWidth(
  workbook: Workbook,
  sheet: Sheet,
  position: Position,
): number {
  const style = workbook.styles[getStyleIndex(sheet, position)];
  const { text } = getDisplay(workbook, sheet, position);

  return text === ''
    ? 0
    : Math.ceil(
        Math.max(
          ...text
            .split('\n')
            .map((line) => getTurnedTextSize(style, line).width),
        ) + getIndentWidth(style),
      ) +
        2 * CELL_PADDING +
        1;
}

/** Width that shows all the texts of a column. */
export function getFitWidth(
  workbook: Workbook,
  sheet: Sheet,
  column: number,
): number {
  let width = 0;

  for (let row = 0; row <= getUsedRange(sheet).bottom; row++) {
    const position = { column, row };

    if (getCell(sheet, position) && !findMerge(sheet.merges, position)) {
      width = Math.max(width, getContentWidth(workbook, sheet, position));
    }
  }
  return width === 0
    ? sheet.defaultColumnWidth
    : Math.max(width, MIN_COLUMN_WIDTH);
}

export function getGeometry(workbook: Workbook, sheet: Sheet): Geometry {
  let geometry = geometries.get(sheet);

  if (!geometry) {
    const { columns, defaultColumnWidth, defaultRowHeight, rows } = sheet;

    geometry = {
      columns: createAxis(
        defaultColumnWidth,
        getSizes(columns, ({ width = defaultColumnWidth }) => width),
      ),
      rows: createAxis(
        defaultRowHeight,
        getSizes(
          rows,
          (row, index) =>
            row.height ?? getAutoHeight(workbook, sheet, row, index),
        ).filter(([, size]) => size !== defaultRowHeight),
      ),
    };
    geometries.set(sheet, geometry);
  }
  return geometry;
}

function getAutoHeight(
  workbook: Workbook,
  sheet: Sheet,
  row: Row,
  index: number,
): number {
  let heights = autoHeights.get(sheet.columns);

  if (!heights) {
    heights = new WeakMap();
    autoHeights.set(sheet.columns, heights);
  }
  let height = heights.get(row);

  if (height === undefined) {
    height = sheet.defaultRowHeight;

    for (const [column, { styleIndex }] of row.cells) {
      const style = workbook.styles[styleIndex];

      if (
        style.isWrapped ||
        style.rotation ||
        getLineHeight(style) >= sheet.defaultRowHeight
      ) {
        height = Math.max(
          height,
          getCellHeight(workbook, sheet, index, column),
        );
      }
    }
    heights.set(row, height);
  }
  return height;
}

function getCellHeight(
  workbook: Workbook,
  sheet: Sheet,
  row: number,
  column: number,
): number {
  const position = { column, row };
  const { text } = getDisplay(workbook, sheet, position);

  if (text === '' || findMerge(sheet.merges, position)) {
    return 0;
  }
  const style = workbook.styles[getCell(sheet, position)?.styleIndex ?? 0];

  if (style.rotation) {
    return Math.ceil(getTurnedTextSize(style, text).height) + 2;
  }
  const { width = sheet.defaultColumnWidth } = sheet.columns.get(column) ?? {};
  const lines = style.isWrapped
    ? wrapText(text, width - 2 * CELL_PADDING - getIndentWidth(style), (part) =>
        getTextWidth(part, getFont(style)),
      )
    : [text];

  return lines.length * getLineHeight(style) + 1;
}

function getSizes<T extends Column | Row>(
  items: ReadonlyMap<number, T>,
  getSize: (item: T, index: number) => number,
): [index: number, size: number][] {
  return Array.from(items, ([index, item]) => [
    index,
    item.isHidden ? 0 : getSize(item, index),
  ]);
}

function getTurnedTextSize(
  style: CellStyle,
  text: string,
): { height: number; width: number } {
  const font = getFont(style);
  const lineHeight = getLineHeight(style);

  return style.rotation === STACKED_ROTATION
    ? {
        height: Array.from(text).length * lineHeight,
        width: getTextWidth('W', font),
      }
    : getTurnedSize(style, getTextWidth(text, font), lineHeight);
}
