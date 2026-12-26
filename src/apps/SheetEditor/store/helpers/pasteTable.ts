import {
  type Position,
  type Range,
  type Sheet,
  type Workbook,
} from '../../types/Workbook';
import { type CellChange, getStyleIndex, updateSheet } from '../utils/cells';
import { createFilterTest } from '../utils/filters';
import {
  createRange,
  getTopLeft,
  intersectRanges,
  intersects,
  isInRange,
  isSingleCell,
  WHOLE_SHEET,
} from '../utils/ranges';
import { createStyleList } from '../utils/styles';
import { checkMerges } from './checkMerges';
import { createTypedCell } from './createTypedCell';
import { editCells } from './editCells';
import { type PastedCell } from './readHtmlTable';

/** Writes what comes from another app from the first cell of a range. */
export function pasteTable(
  workbook: Workbook,
  sheet: Sheet,
  table: readonly (readonly (PastedCell | undefined)[])[],
  target: Range,
): { range: Range; workbook: Workbook } {
  const start = getTopLeft(target);
  const { addStyle, styles } = createStyleList(workbook.styles);
  const width = Math.max(...table.map((row) => row.length), 1);
  const isFiltered = createFilterTest(sheet, workbook.tables);
  const isSingle = table.length === 1 && width === 1;
  const range =
    intersectRanges(
      isSingle
        ? target
        : createRange(start, {
            column: start.column + width - 1,
            row: start.row + table.length - 1,
          }),
      WHOLE_SHEET,
    ) ?? target;
  const changes: CellChange[] = [];
  const merges: Range[] = [];

  for (let row = range.top; row <= range.bottom; row++) {
    if (isSingle && row > range.top && isFiltered(row)) {
      continue;
    }
    for (let column = range.left; column <= range.right; column++) {
      const position = { column, row };
      const pastedCell = isSingle
        ? table[0][0]
        : table[row - range.top][column - range.left];
      const {
        columnSpan = 1,
        rowSpan = 1,
        style,
        text = '',
      } = pastedCell ?? {};
      const cell = createPastedCell(
        text,
        pastedCell?.value,
        {
          ...styles[style ? 0 : getStyleIndex(sheet, position)],
          ...style,
        },
        workbook,
        sheet,
        position,
      );
      const merge = createRange(position, {
        column: Math.min(column + columnSpan - 1, range.right),
        row: Math.min(row + rowSpan - 1, range.bottom),
      });

      changes.push({
        cell: { ...cell.content, styleIndex: addStyle(cell.style) },
        position,
      });
      if (!isSingleCell(merge)) {
        merges.push(merge);
      }
    }
  }
  checkMerges(workbook, sheet.id, merges);
  const newWorkbook = editCells(workbook, sheet.id, changes);

  return {
    range,
    workbook: {
      ...updateSheet(newWorkbook, sheet.id, (newSheet) => ({
        ...newSheet,
        merges: [
          ...newSheet.merges.filter(
            (merge) =>
              // Pasting one cell in a merge keeps it
              !merges.some((other) => intersects(merge, other)) &&
              (isInRange(merge, start) || !intersects(merge, range)),
          ),
          ...merges,
        ],
      })),
      styles,
    },
  };
}

function createPastedCell(
  text: string,
  value: PastedCell['value'],
  style: Workbook['styles'][number],
  workbook: Workbook,
  sheet: Sheet,
  position: Position,
) {
  if (value !== undefined) {
    return { content: { value }, style };
  }
  try {
    const { style: typedStyle, ...content } = createTypedCell(
      text,
      style,
      workbook,
      sheet,
      position,
    );

    return { content, style: typedStyle };
  } catch {
    // A formula with a mistake
    return { content: { value: text }, style };
  }
}
