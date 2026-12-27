import { COLUMNS_MAX, ROWS_MAX } from '../formulas/addresses';
import { type Position, type Range, type Sheet } from '../types/Workbook';
import { getActiveSheet, getSelection } from './documentActions';
import { getGridSize } from './getGridSize';
import { type Selection, useSheetStore } from './useSheetStore';
import { getCell, getRegion, getUsedRange, isFilled } from './utils/cells';
import {
  createRange,
  expandToMerges,
  findMerge,
  getTopLeft,
  isInRange,
  isSamePosition,
  isSameRange,
  isSingleCell,
  WHOLE_SHEET,
} from './utils/ranges';

/** One of them is 0 and the other one -1 or 1. */
export type Direction = { columns: number; rows: number };

type SelectOptions = {
  /** Keeps the ranges already selected. */
  isAdding?: boolean;
  /** Moves the corner of the last range instead. */
  isExtending?: boolean;
};

const { getState, setState } = useSheetStore;

/** Goes to the next cell with Tab or Enter, inside the selection if it has several ones. */
export function advance(axis: 'column' | 'row', step: -1 | 1): void {
  const state = getState();
  const selection = getSelection(state);
  const { active, entryColumn, ranges } = selection;
  const sheet = getActiveSheet(state);
  const [range] = ranges;
  const isOneCell =
    ranges.length === 1 &&
    (isSingleCell(range) ||
      sheet.merges.some((merge) => isSameRange(merge, range)));

  if (!isOneCell) {
    const next = getNextInRanges(sheet, ranges, active, axis, step);

    setSelection({
      ...selection,
      active: next.position,
      focus: next.position,
      ranges: next.ranges,
    });
    return;
  }
  if (axis === 'column') {
    const target = getNeighbour(sheet, active, { columns: step, rows: 0 });

    select(target);
    setSelection({
      ...getSelection(getState()),
      entryColumn: entryColumn ?? active.column,
    });
  } else {
    const target = getNeighbour(sheet, active, { columns: 0, rows: step });

    select({ ...target, column: entryColumn ?? target.column });
  }
}

/** Next edge of the filled cells, as Excel does with Ctrl. */
export function getJumpTarget(
  sheet: Sheet,
  from: Position,
  { columns, rows }: Direction,
): Position {
  const getNext = ({ column, row }: Position): Position => ({
    column: column + columns,
    row: row + rows,
  });
  const isFilledAt = (position: Position) => isFilled(getCell(sheet, position));
  const { bottom, right } = getUsedRange(sheet);
  let position = getNext(from);

  if (!isInRange(WHOLE_SHEET, position)) {
    return from;
  }
  if (isFilledAt(from) && isFilledAt(position)) {
    while (isFilledAt(getNext(position))) {
      position = getNext(position);
    }
    return position;
  }
  while (isInRange(WHOLE_SHEET, position) && !isFilledAt(position)) {
    // Nothing is filled beyond
    if (position.row > bottom || position.column > right) {
      const size = getGridSize(sheet);

      if (rows > 0) {
        return { ...from, row: Math.max(size.rows - 1, from.row) };
      }
      if (columns > 0) {
        return { ...from, column: Math.max(size.columns - 1, from.column) };
      }
    }
    position = getNext(position);
  }
  return {
    column: Math.min(Math.max(position.column, 0), COLUMNS_MAX - 1),
    row: Math.min(Math.max(position.row, 0), ROWS_MAX - 1),
  };
}

export function getLastCell(sheet: Sheet): Position {
  const { bottom, right } = getUsedRange(sheet);

  return { column: right, row: bottom };
}

/** Next visible cell, after the merge if there is one. */
export function getNeighbour(
  sheet: Sheet,
  from: Position,
  { columns, rows }: Direction,
): Position {
  const merge = findMerge(sheet.merges, from) ?? createRange(from);
  const position = {
    column: columns > 0 ? merge.right : columns < 0 ? merge.left : from.column,
    row: rows > 0 ? merge.bottom : rows < 0 ? merge.top : from.row,
  };

  do {
    position.column += columns;
    position.row += rows;

    if (!isInRange(WHOLE_SHEET, position)) {
      return from;
    }
  } while (
    sheet.columns.get(position.column)?.isHidden ||
    sheet.rows.get(position.row)?.isHidden
  );
  return position;
}

/** Moves the active cell, or the end of the selection. */
export function moveSelection(
  direction: Direction,
  { isExtending = false, isJumping = false } = {},
): void {
  const state = getState();
  const { active, focus } = getSelection(state);
  const sheet = getActiveSheet(state);
  const from = isExtending ? focus : active;

  select(
    isJumping
      ? getJumpTarget(sheet, from, direction)
      : getNeighbour(sheet, from, direction),
    { isExtending },
  );
}

export function select(
  position: Position,
  { isAdding = false, isExtending = false }: SelectOptions = {},
): void {
  const state = getState();
  const { active, ranges } = getSelection(state);
  const { merges } = getActiveSheet(state);

  if (isExtending) {
    setSelection({
      active,
      focus: position,
      ranges: [
        ...ranges.slice(0, -1),
        expandToMerges(createRange(active, position), merges),
      ],
    });
    return;
  }
  const range = findMerge(merges, position) ?? createRange(position);
  const start = getTopLeft(range);

  setSelection({
    active: start,
    focus: start,
    ranges: isAdding ? [...ranges, range] : [range],
  });
}

/** Selects the cells around the active one, then the whole sheet. */
export function selectAll(): void {
  const state = getState();
  const { active, ranges } = getSelection(state);
  const region = getRegion(getActiveSheet(state), active);
  const range =
    isSingleCell(region) || isSameRange(region, ranges[ranges.length - 1])
      ? WHOLE_SHEET
      : region;

  selectRange(range, active);
}

/** Selects whole rows or columns, up to the one at the position if it is extended. */
export function selectLines(
  axis: 'column' | 'row',
  index: number,
  { isAdding = false, isExtending = false }: SelectOptions = {},
): void {
  const state = getState();
  const { active, ranges } = getSelection(state);
  const start = isExtending ? active[axis] : index;
  const range =
    axis === 'column'
      ? {
          ...WHOLE_SHEET,
          left: Math.min(start, index),
          right: Math.max(start, index),
        }
      : {
          ...WHOLE_SHEET,
          bottom: Math.max(start, index),
          top: Math.min(start, index),
        };
  const position =
    axis === 'column' ? { column: index, row: 0 } : { column: 0, row: index };

  setSelection({
    active: isExtending ? active : position,
    focus: position,
    ranges: isExtending
      ? [...ranges.slice(0, -1), range]
      : [...(isAdding ? ranges : []), range],
  });
}

export function selectRange(
  range: Range,
  active: Position = getTopLeft(range),
): void {
  setSelection({ active, focus: active, ranges: [range] });
}

export function selectWholeLines(axis: 'column' | 'row'): void {
  const { active, ranges } = getSelection(getState());
  const range = ranges[ranges.length - 1];

  selectRange(
    axis === 'column'
      ? { ...WHOLE_SHEET, left: range.left, right: range.right }
      : { ...WHOLE_SHEET, bottom: range.bottom, top: range.top },
    active,
  );
}

function getNextInRanges(
  sheet: Sheet,
  ranges: readonly Range[],
  active: Position,
  axis: 'column' | 'row',
  step: -1 | 1,
): { position: Position; ranges: readonly Range[] } {
  const range = ranges[ranges.length - 1];
  const { bottom, left, right, top } = range;
  const { column, row } = active;
  let position =
    axis === 'row'
      ? { column, row: row + step }
      : { column: column + step, row };

  if (axis === 'row' && (position.row > bottom || position.row < top)) {
    position = { column: column + step, row: step > 0 ? top : bottom };
  } else if (
    axis === 'column' &&
    (position.column > right || position.column < left)
  ) {
    position = { column: step > 0 ? left : right, row: row + step };
  }
  if (isInRange(range, position)) {
    const merge = findMerge(sheet.merges, position);

    // The cells covered by a merge are skipped
    return merge && !isSamePosition(getTopLeft(merge), position)
      ? getNextInRanges(sheet, ranges, position, axis, step)
      : { position, ranges };
  }
  // The range that has the active cell is the last one
  const nextRanges =
    step > 0
      ? [...ranges.slice(1), ranges[0]]
      : [range, ...ranges.slice(0, -1)];
  const nextRange = nextRanges[nextRanges.length - 1];

  return {
    position:
      step > 0
        ? getTopLeft(nextRange)
        : { column: nextRange.right, row: nextRange.bottom },
    ranges: nextRanges,
  };
}

function setSelection(selection: Selection): void {
  const { selections, sheetId } = getState();

  setState({ selections: new Map(selections).set(sheetId, selection) });
}
