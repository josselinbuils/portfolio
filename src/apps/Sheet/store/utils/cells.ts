import {
  type Cell,
  type Position,
  type Range,
  type Sheet,
  type Workbook,
} from '../../types/Workbook';
import { createRange } from './ranges';

export type CellChange = { cell: Cell | undefined; position: Position };

const arrayRanges = new WeakMap<Sheet['rows'], Range[]>();
const usedRanges = new WeakMap<Sheet['rows'], Range>();

/** Calls back for the cells of a range that exist. */
export function forEachCell(
  { rows }: Sheet,
  range: Range,
  callback: (cell: Cell, position: Position) => void,
): void {
  function visitRow(row: number) {
    const cells = rows.get(row)?.cells;

    if (!cells) {
      return;
    }
    if (range.right - range.left < cells.size) {
      for (let column = range.left; column <= range.right; column++) {
        const cell = cells.get(column);

        if (cell) {
          callback(cell, { column, row });
        }
      }
    } else {
      for (const [column, cell] of cells) {
        if (column >= range.left && column <= range.right) {
          callback(cell, { column, row });
        }
      }
    }
  }

  if (range.bottom - range.top < rows.size) {
    for (let row = range.top; row <= range.bottom; row++) {
      visitRow(row);
    }
  } else {
    for (const row of rows.keys()) {
      if (row >= range.top && row <= range.bottom) {
        visitRow(row);
      }
    }
  }
}

/** Ranges filled by the array formulas of a sheet. */
export function getArrayRanges({ rows }: Sheet): readonly Range[] {
  let ranges = arrayRanges.get(rows);

  if (!ranges) {
    ranges = [];

    for (const { cells } of rows.values()) {
      for (const { arrayRange } of cells.values()) {
        if (arrayRange) {
          ranges.push(arrayRange);
        }
      }
    }
    arrayRanges.set(rows, ranges);
  }
  return ranges;
}

export function getCell(
  { rows }: Sheet,
  { column, row }: Position,
): Cell | undefined {
  return rows.get(row)?.cells.get(column);
}

/** The filled cells around a position, up to empty rows and columns. */
export function getRegion(sheet: Sheet, position: Position): Range {
  // Next row or column of each side, with its corners
  const sides = [
    ({ bottom, left, right }: Range) => ({
      bottom: bottom + 1,
      left: left - 1,
      right: right + 1,
      top: bottom + 1,
    }),
    ({ bottom, right, top }: Range) => ({
      bottom: bottom + 1,
      left: right + 1,
      right: right + 1,
      top: top - 1,
    }),
    ({ left, right, top }: Range) => ({
      bottom: top - 1,
      left: left - 1,
      right: right + 1,
      top: top - 1,
    }),
    ({ bottom, left, top }: Range) => ({
      bottom: bottom + 1,
      left: left - 1,
      right: left - 1,
      top: top - 1,
    }),
  ];
  let region = createRange(position);
  let lastRegion: Range | undefined;

  while (region !== lastRegion) {
    lastRegion = region;

    for (const getSide of sides) {
      for (
        let side = getSide(region);
        hasContent(sheet, side);
        side = getSide(region)
      ) {
        region = {
          bottom: Math.max(region.bottom, side.top),
          left: Math.min(region.left, side.right),
          right: Math.max(region.right, side.left),
          top: Math.min(region.top, side.bottom),
        };
      }
    }
  }
  return region;
}

export function getSheet(
  { sheets }: Pick<Workbook, 'sheets'>,
  sheetId: string,
): Sheet {
  return sheets.find(({ id }) => id === sheetId) ?? sheets[0];
}

export function getStyleIndex(
  { columns, rows }: Sheet,
  { column, row }: Position,
): number {
  const rowContent = rows.get(row);

  return (
    rowContent?.cells.get(column)?.styleIndex ??
    rowContent?.styleIndex ??
    columns.get(column)?.styleIndex ??
    0
  );
}

/** Range of the filled cells, a single empty one if there is none. */
export function getUsedRange({ rows }: Sheet): Range {
  let range = usedRanges.get(rows);

  if (!range) {
    for (const [row, { cells }] of rows) {
      for (const [column, cell] of cells) {
        if (isFilled(cell)) {
          range = range
            ? {
                bottom: Math.max(range.bottom, row),
                left: Math.min(range.left, column),
                right: Math.max(range.right, column),
                top: Math.min(range.top, row),
              }
            : createRange({ column, row });
        }
      }
    }
    range ??= createRange({ column: 0, row: 0 });
    usedRanges.set(rows, range);
  }
  return range;
}

export function hasContent(sheet: Sheet, range: Range): boolean {
  let isContentFound = false;

  forEachCell(sheet, range, (cell) => {
    isContentFound ||= isFilled(cell);
  });
  return isContentFound;
}

export function isFilled(cell: Cell | undefined): boolean {
  return cell?.formula !== undefined || cell?.value !== undefined;
}

export function setCells(sheet: Sheet, changes: Iterable<CellChange>): Sheet {
  const changedCells = new Map<number, Map<number, Cell>>();
  const rows = new Map(sheet.rows);

  for (const {
    cell,
    position: { column, row },
  } of changes) {
    let cells = changedCells.get(row);

    if (!cells) {
      cells = new Map(rows.get(row)?.cells);
      changedCells.set(row, cells);
      rows.set(row, { ...rows.get(row), cells });
    }
    if (cell) {
      cells.set(column, cell);
    } else {
      cells.delete(column);
    }
  }
  return { ...sheet, rows };
}

export function updateSheet(
  workbook: Workbook,
  sheetId: string,
  update: (sheet: Sheet) => Sheet,
): Workbook {
  return {
    ...workbook,
    sheets: workbook.sheets.map((sheet) =>
      sheet.id === sheetId ? update(sheet) : sheet,
    ),
  };
}
