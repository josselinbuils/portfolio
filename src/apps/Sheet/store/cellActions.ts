import { removePivots } from '../pivots/removePivots';
import { type Border, type CellStyle } from '../types/CellStyle';
import {
  type Cell,
  type Position,
  type Range,
  type Workbook,
} from '../types/Workbook';
import { edit, getActiveSheet, getSelection } from './documentActions';
import { startEditing } from './editingActions';
import { getDisplay } from './getDisplay';
import { checkMerges } from './helpers/checkMerges';
import { editCells } from './helpers/editCells';
import { fillCells } from './helpers/fillCells';
import { type BorderKind, getBorderChange } from './helpers/getBorderChange';
import { sortRows } from './helpers/sortRows';
import { useSheetStore } from './useSheetStore';
import {
  type CellChange,
  forEachCell,
  getCell,
  getRegion,
  getSheet,
  getStyleIndex,
  getUsedRange,
  isFilled,
  updateSheet,
} from './utils/cells';
import { createFilterTest } from './utils/filters';
import { getReferenceText } from './utils/formulaText';
import {
  containsRange,
  createRange,
  getTopLeft,
  intersects,
  isInRange,
  isSamePosition,
  isSameRange,
  isSingleCell,
  WHOLE_SHEET,
} from './utils/ranges';
import { restyle } from './utils/styles';

export { type BorderKind };

const { getState } = useSheetStore;

/** Adds or removes a decimal in the number format of the selection. */
export function changeDecimals(change: -1 | 1): void {
  edit((workbook, sheet) => {
    const { active } = getSelection(getState());
    const format = workbook.styles[getStyleIndex(sheet, active)].format;
    const { text } = getDisplay(workbook, sheet, active);
    const decimals =
      format === 'General'
        ? (/[.,](\d+)$/.exec(text)?.[1].length ?? 0)
        : (/\.(0+)/.exec(format)?.[1].length ?? 0);
    const newDecimals = Math.max(decimals + change, 0);
    const newPart = newDecimals > 0 ? `.${'0'.repeat(newDecimals)}` : '';

    return restyle(workbook, sheet.id, getRanges(), (style) => ({
      ...style,
      format:
        style.format === 'General'
          ? `0${newPart}`
          : style.format.replaceAll(/0(?:\.0+)?(?![0,.])/g, `0${newPart}`),
    }));
  });
}

/** With the pivot tables that are whole in it. The rows hidden by a filter are kept. */
export function clearSelection(): void {
  edit((initialWorkbook, initialSheet) => {
    const workbook = removePivots(
      initialWorkbook,
      ({ range, sheetId }) =>
        sheetId === initialSheet.id &&
        getRanges().some((selected) => containsRange(selected, range)),
    );
    const sheet = getSheet(workbook, initialSheet.id);
    const changes: CellChange[] = [];
    const isFiltered = createFilterTest(sheet, workbook.tables);

    for (const range of getRanges()) {
      forEachCell(sheet, range, (cell, position) => {
        if (isFilled(cell) && !isFiltered(position.row)) {
          changes.push({ cell: { styleIndex: cell.styleIndex }, position });
        }
      });
    }
    return changes.length > 0
      ? editCells(workbook, sheet.id, changes)
      : workbook;
  });
}

/** Fills down as far as the cells beside the range go. */
export function fillDownToNeighbours(): void {
  const { ranges } = getSelection(getState());
  const range = ranges[ranges.length - 1];
  const sheet = getActiveSheet(getState());
  const next = range.bottom + 1;
  const columns = [range.left - 1, range.right + 1].filter(
    (column) => column >= 0,
  );
  const neighbour = columns.find((column) =>
    isFilled(getCell(sheet, { column, row: next })),
  );

  if (neighbour === undefined) {
    return;
  }
  let bottom = next;

  while (
    isFilled(getCell(sheet, { column: neighbour, row: bottom + 1 })) &&
    // The cells already filled are kept
    !isFilled(getCell(sheet, { column: range.left, row: bottom + 1 }))
  ) {
    bottom++;
  }
  fillRange(range, { ...range, bottom });
}

/** Continues the cells of a range in a larger one. */
export function fillRange(source: Range, target: Range): void {
  if (isSameRange(source, target)) {
    return;
  }
  edit(
    (workbook, sheet) =>
      fillCells(workbook, sheet, source, target, { isSeries: true }),
    {
      active: getSelection(getState()).active,
      focus: { column: target.right, row: target.bottom },
      ranges: [target],
    },
  );
}

/** Copies the first cells of the selection in the next ones. */
export function fillSelection(axis: 'column' | 'row'): void {
  const { ranges } = getSelection(getState());
  const range = ranges[ranges.length - 1];
  const { left, top } = range;

  if (axis === 'row' ? range.bottom > top : range.right > left) {
    edit((workbook, sheet) =>
      fillCells(
        workbook,
        sheet,
        axis === 'row' ? { ...range, bottom: top } : { ...range, right: left },
        range,
        { isSeries: false },
      ),
    );
  }
}

export function getActiveStyle(state = getState()): CellStyle {
  const { styles } = state.history.present.workbook;

  return styles[
    getStyleIndex(getActiveSheet(state), getSelection(state).active)
  ];
}

/** Writes a sum of the cells above the active one, or at its left. */
export function insertSum(): void {
  const { active, ranges } = getSelection(getState());
  const sheet = getActiveSheet(getState());
  const { workbook } = getState().history.present;
  const range = ranges[ranges.length - 1];
  const isNumber = (position: Position) =>
    typeof getDisplay(workbook, sheet, position).value === 'number';

  // Under a selected range, or at its right if it is a row
  if (!isSingleCell(range)) {
    const isRow = range.top === range.bottom;
    const lines = isRow
      ? [range]
      : Array.from({ length: range.right - range.left + 1 }, (_, index) => ({
          ...range,
          left: range.left + index,
          right: range.left + index,
        }));

    edit((currentWorkbook) =>
      editCells(
        currentWorkbook,
        sheet.id,
        lines.map((line): CellChange => {
          const { bottom, left, right } = line;
          const isLastEmpty = !isFilled(
            getCell(sheet, { column: right, row: bottom }),
          );
          const position = {
            column: isRow ? right + (isLastEmpty ? 0 : 1) : left,
            row: isRow ? bottom : bottom + (isLastEmpty ? 0 : 1),
          };
          const source = {
            ...line,
            bottom: isRow || !isLastEmpty ? bottom : bottom - 1,
            right: isRow && isLastEmpty ? right - 1 : right,
          };

          return {
            cell: {
              formula: `SUM(${getReferenceText(source)})`,
              styleIndex: getStyleIndex(sheet, getTopLeft(source)),
            },
            position,
          };
        }),
      ),
    );
    return;
  }
  const directions = [
    { columns: 0, rows: -1 },
    { columns: -1, rows: 0 },
  ];

  for (const { columns, rows } of directions) {
    const last = { column: active.column + columns, row: active.row + rows };
    let first = last;

    while (isNumber(first)) {
      first = { column: first.column + columns, row: first.row + rows };
    }
    if (first !== last) {
      const source = createRange(last, {
        column: first.column - columns,
        row: first.row - rows,
      });
      startEditing(`=SUM(${getReferenceText(source)})`, {
        areArrowsFree: true,
      });
      return;
    }
  }
  startEditing('=SUM(', { areArrowsFree: false });
}

export function isInSelection(position: Position): boolean {
  return getRanges().some((range) => isInRange(range, position));
}

export function setBorders(kind: BorderKind, border: Border): void {
  edit((workbook, sheet) => {
    const newWorkbook = restyle(
      workbook,
      sheet.id,
      getRanges(),
      (style, sides) => ({
        ...style,
        ...getBorderChange(kind, border, sides),
      }),
    );

    return kind === 'none'
      ? removeOuterBorders(newWorkbook, sheet.id)
      : newWorkbook;
  });
}

/** What is being typed stays open. */
export function setStyle(change: Partial<CellStyle>): void {
  const { editing } = getState();

  edit((workbook, sheet) =>
    restyle(workbook, sheet.id, getRanges(), (style) => ({
      ...style,
      ...change,
    })),
  );
  useSheetStore.setState({ editing });
}

/** Sorts the rows of the selection, or the ones around the active cell, by its column. */
export function sortSelection(isDescending: boolean): void {
  const { active, ranges } = getSelection(getState());
  const range = ranges[ranges.length - 1];
  const sheet = getActiveSheet(getState());
  const used = getUsedRange(sheet);
  const sortedRange = isSingleCell(range)
    ? getRegion(sheet, active)
    : {
        ...range,
        bottom: Math.min(range.bottom, used.bottom),
        right: Math.min(range.right, used.right),
      };

  edit(
    (workbook) =>
      sortRows(workbook, sheet, sortedRange, active.column, isDescending),
    { active, focus: active, ranges: [sortedRange] },
  );
}

/** Merges each selected range, or splits the merges that they have. */
export function toggleMerge(): void {
  edit((workbook, sheet) => {
    const ranges = getRanges();
    const hasMerge = sheet.merges.some((merge) =>
      ranges.some((range) => intersects(range, merge)),
    );

    if (hasMerge) {
      return updateSheet(workbook, sheet.id, () => ({
        ...sheet,
        merges: sheet.merges.filter(
          (merge) => !ranges.some((range) => intersects(range, merge)),
        ),
      }));
    }
    const merges = ranges.filter((range) => !isSingleCell(range));

    checkMerges(workbook, sheet.id, merges);
    // Only the first content of each one is kept
    const changes = merges.flatMap((merge) => {
      const topLeft = getTopLeft(merge);
      const cells: CellChange[] = [];
      let content: Cell | undefined;

      forEachCell(sheet, merge, (cell, position) => {
        if (isFilled(cell)) {
          content = isSamePosition(position, topLeft)
            ? cell
            : (content ?? cell);
          cells.push({ cell: { styleIndex: cell.styleIndex }, position });
        }
      });
      if (content) {
        cells.push({
          cell: {
            ...content,
            styleIndex: getStyleIndex(sheet, topLeft),
          },
          position: topLeft,
        });
      }
      return cells;
    });

    return updateSheet(
      editCells(workbook, sheet.id, changes),
      sheet.id,
      (newSheet) => ({ ...newSheet, merges: [...newSheet.merges, ...merges] }),
    );
  });
}

/** Turns on a part of the style for the whole selection, or off if the active cell has it. */
export function toggleStyle(
  name: 'isBold' | 'isItalic' | 'isStruck' | 'isUnderlined' | 'isWrapped',
): void {
  setStyle({ [name]: getActiveStyle()[name] ? undefined : true });
}

function getRanges(): readonly Range[] {
  return getSelection(getState()).ranges;
}

/** The ones that the cells around the selection have on the same lines. */
function removeOuterBorders(workbook: Workbook, sheetId: string): Workbook {
  return getRanges()
    .flatMap((range) => [
      {
        around: { ...range, bottom: range.top - 1, top: range.top - 1 },
        side: 'borderBottom',
      },
      {
        around: { ...range, bottom: range.bottom + 1, top: range.bottom + 1 },
        side: 'borderTop',
      },
      {
        around: { ...range, left: range.left - 1, right: range.left - 1 },
        side: 'borderRight',
      },
      {
        around: { ...range, left: range.right + 1, right: range.right + 1 },
        side: 'borderLeft',
      },
    ])
    .filter(({ around }) => containsRange(WHOLE_SHEET, around))
    .reduce(
      (result, { around, side }) =>
        restyle(result, sheetId, [around], (style) => ({
          ...style,
          [side]: undefined,
        })),
      workbook,
    );
}
