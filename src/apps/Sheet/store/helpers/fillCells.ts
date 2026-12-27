import {
  type Position,
  type Range,
  type Sheet,
  type Workbook,
} from '../../types/Workbook';
import {
  type CellChange,
  getCell,
  getStyleIndex,
  updateSheet,
} from '../utils/cells';
import { createFilterTest } from '../utils/filters';
import { createCellCopier } from './createCellCopier';
import { createSeries } from './createSeries';
import { editCells } from './editCells';
import { freezeCells } from './freezeCells';
import { pasteSheetRules, splitHiddenRows } from './sheetRules';

/** Fills a range from the cells of a smaller one, which is at one of its ends. */
export function fillCells(
  workbook: Workbook,
  sheet: Sheet,
  source: Range,
  target: Range,
  { isSeries }: { isSeries: boolean },
): Workbook {
  const isVertical =
    source.left === target.left && source.right === target.right;
  const changes: CellChange[] = [];
  const [start, end, first, last, line, lastLine] = isVertical
    ? [
        source.top,
        source.bottom,
        target.top,
        target.bottom,
        source.left,
        source.right,
      ]
    : [
        source.left,
        source.right,
        target.left,
        target.right,
        source.top,
        source.bottom,
      ];
  const length = end - start + 1;
  const copyCell = createCellCopier(freezeCells(sheet, source), source);
  const isFiltered = createFilterTest(sheet, workbook.tables);

  for (let lineIndex = line; lineIndex <= lastLine; lineIndex++) {
    const getPosition = (index: number): Position =>
      isVertical
        ? { column: lineIndex, row: start + index }
        : { column: start + index, row: lineIndex };
    const cells = Array.from({ length }, (_, index) =>
      getCell(sheet, getPosition(index)),
    );
    const getNext =
      isSeries && cells.every((cell) => cell?.formula === undefined)
        ? createSeries(
            cells.map((cell) => cell?.value),
            {
              format:
                workbook.styles[getStyleIndex(sheet, getPosition(0))].format,
              usesDates1904: workbook.usesDates1904,
            },
          )
        : undefined;

    for (let index = first - start; index <= last - start; index++) {
      const position = getPosition(index);

      if ((index >= 0 && index < length) || isFiltered(position.row)) {
        continue;
      }
      const sourceIndex = ((index % length) + length) % length;
      const sourcePosition = getPosition(sourceIndex);
      const distance = index - sourceIndex;

      changes.push({
        cell: {
          ...copyCell(sourcePosition, {
            columns: isVertical ? 0 : distance,
            rows: isVertical ? distance : 0,
          }),
          ...(getNext && { value: getNext(index) }),
          styleIndex: getStyleIndex(sheet, sourcePosition),
        },
        position,
      });
    }
  }
  return updateSheet(
    editCells(workbook, sheet.id, changes),
    sheet.id,
    (newSheet) => ({
      ...newSheet,
      ...pasteSheetRules(
        newSheet,
        sheet,
        source,
        source,
        splitHiddenRows(target, isFiltered),
      ),
    }),
  );
}
