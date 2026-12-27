import {
  type Column,
  type Position,
  type Range,
  type Sheet,
  type Workbook,
} from '../../types/Workbook';
import { type Clipboard } from '../useSheetStore';
import {
  type CellChange,
  getCell,
  getStyleIndex,
  getUsedRange,
  updateSheet,
} from '../utils/cells';
import { createFilterTest } from '../utils/filters';
import {
  containsRange,
  intersectRanges,
  intersects,
  isInRange,
  isWholeColumns,
  isWholeRows,
  joinRanges,
  movePosition,
  moveRange,
  WHOLE_SHEET,
} from '../utils/ranges';
import { createStyleList } from '../utils/styles';
import { checkMerges } from './checkMerges';
import { createCellCopier } from './createCellCopier';
import { editCells } from './editCells';
import { replaceAttachments } from './replaceAttachments';
import { pasteSheetRules, splitHiddenRows } from './sheetRules';

/** Copies cells to a range, as many times as it can contain them. */
export function pasteCells(
  workbook: Workbook,
  {
    range: sourceRange,
    sheet: source,
    workbook: { styles: sourceStyles },
  }: Pick<Clipboard, 'range' | 'sheet' | 'workbook'>,
  sheet: Sheet,
  target: Range,
  isValuesOnly: boolean,
): { range: Range; workbook: Workbook } {
  const height = sourceRange.bottom - sourceRange.top + 1;
  const width = sourceRange.right - sourceRange.left + 1;
  const rowRepeat = getRepeat(target.bottom - target.top + 1, height);
  const columnRepeat = getRepeat(target.right - target.left + 1, width);
  // Where nothing is left to copy or to replace
  const used = joinRanges(getUsedRange(source), getUsedRange(sheet));
  const { bottom, right } =
    intersectRanges(sourceRange, {
      bottom: isWholeColumns(sourceRange) ? used.bottom : sourceRange.bottom,
      left: 0,
      right: isWholeRows(sourceRange) ? used.right : sourceRange.right,
      top: 0,
    }) ?? sourceRange;
  const { addStyle, styles } = createStyleList(workbook.styles);
  // The styles are the same ones, unless the copy was made before an undo
  const findStyle = (index: number) =>
    styles.at(index) === sourceStyles[index]
      ? index
      : addStyle(sourceStyles[index]);
  const isFiltered = createFilterTest(sheet, workbook.tables);
  // The rows hidden by a filter are not where the visitor sees one cell go
  const isSkipped = ({ row }: Position) =>
    height === 1 && rowRepeat > 1 && isFiltered(row);
  const copyCell = createCellCopier(source, sourceRange);
  const changes: CellChange[] = [];
  const distances: { columns: number; rows: number }[] = [];
  const columns = new Map<number, Column>(sheet.columns);
  const merges: Range[] = [];

  for (let rowIndex = 0; rowIndex < rowRepeat; rowIndex++) {
    for (let columnIndex = 0; columnIndex < columnRepeat; columnIndex++) {
      const distance = {
        columns: target.left - sourceRange.left + columnIndex * width,
        rows: target.top - sourceRange.top + rowIndex * height,
      };
      distances.push(distance);

      for (let { top: row } = sourceRange; row <= bottom; row++) {
        for (let { left: column } = sourceRange; column <= right; column++) {
          const position = { column, row };
          const newPosition = {
            column: column + distance.columns,
            row: row + distance.rows,
          };

          if (isSkipped(newPosition)) {
            continue;
          }
          changes.push({
            cell: isValuesOnly
              ? {
                  styleIndex: getStyleIndex(sheet, newPosition),
                  value: getCell(source, position)?.value,
                }
              : {
                  ...copyCell(position, distance),
                  styleIndex: findStyle(getStyleIndex(source, position)),
                },
            position: newPosition,
          });
        }
      }
      if (!isValuesOnly) {
        merges.push(
          ...source.merges
            .filter((merge) => containsRange(sourceRange, merge))
            .map((merge) => moveRange(merge, distance))
            .filter((merge) => containsRange(WHOLE_SHEET, merge)),
        );
        if (isWholeColumns(sourceRange)) {
          for (let column = sourceRange.left; column <= right; column++) {
            const { styleIndex, ...content } = source.columns.get(column) ?? {};

            columns.set(column + distance.columns, {
              ...content,
              ...(styleIndex !== undefined && {
                styleIndex: findStyle(styleIndex),
              }),
            });
          }
        }
      }
    }
  }
  const range =
    intersectRanges(
      {
        bottom: target.top + rowRepeat * height - 1,
        left: target.left,
        right: target.left + columnRepeat * width - 1,
        top: target.top,
      },
      WHOLE_SHEET,
    ) ?? target;
  const isPasted = (position: Position) =>
    isInRange(range, position) && !isSkipped(position);
  checkMerges(workbook, sheet.id, merges);
  const newWorkbook = editCells(
    { ...workbook, styles },
    sheet.id,
    changes.filter(
      ({ position }) =>
        position.column <= range.right && position.row <= range.bottom,
    ),
  );

  return {
    range,
    workbook: isValuesOnly
      ? newWorkbook
      : updateSheet(newWorkbook, sheet.id, (newSheet) => ({
          ...newSheet,
          ...replaceAttachments(newSheet, isPasted, source, (position) =>
            isInRange(sourceRange, position)
              ? distances
                  .map((distance) => movePosition(position, distance))
                  .filter(isPasted)
              : [],
          ),
          ...pasteSheetRules(
            newSheet,
            source,
            sourceRange,
            target,
            height === 1 && rowRepeat > 1
              ? splitHiddenRows(range, isFiltered)
              : [range],
          ),
          columns,
          merges: [
            ...newSheet.merges.filter((merge) => !intersects(merge, range)),
            ...merges,
          ],
        })),
  };
}

function getRepeat(targetSize: number, size: number): number {
  return targetSize % size === 0 ? targetSize / size : 1;
}
