import { createRange } from '../../store/utils/ranges';
import {
  type Cell,
  type GetValue,
  type Position,
  type Range,
  type Sheet,
} from '../../types/Workbook';
import { isDynamicFormula } from './fileFormulas';
import { isSameArrayRange } from './ranges';

export type FilledSheet = {
  hasDynamic: boolean;
  /** Whether the formula of a cell can fill any number of cells. */
  isDynamic: (position: Position) => boolean;
  /** Whether the value of a cell comes from the formula of another one. */
  isFilled: (position: Position) => boolean;
  /** With all the cells that the formulas fill, which the app only calculates. */
  sheet: Sheet;
};

/** Cells that a formula fills, unless it is an ordinary one. */
export type GetFilledRange = (
  sheetId: string,
  position: Position,
) => Range | undefined;

export function fillArrays(
  sheet: Sheet,
  getValue: GetValue,
  getFilledRange: GetFilledRange,
  /** Whether a cell is still the one of the file. */
  isOriginal: (cell: Cell, position: Position) => boolean,
): FilledSheet {
  const dynamicKeys = new Set<string>();
  const filledKeys = new Set<string>();
  const newCells: { cell: Cell; position: Position }[] = [];

  sheet.rows.forEach(({ cells }, row) =>
    cells.forEach((cell, column) => {
      if (cell.formula === undefined) {
        return;
      }
      const position = { column, row };
      const { arrayRange, formula, isDynamic } = cell;
      const hasOwnRange =
        arrayRange === undefined && !isOriginal(cell, position);
      const range =
        arrayRange || hasOwnRange
          ? (getFilledRange(sheet.id, position) ??
            arrayRange ??
            (isDynamicFormula(formula) ? createRange(position) : undefined))
          : undefined;

      if (range && (hasOwnRange || isDynamic)) {
        dynamicKeys.add(getKey(position));
      }
      if (!isSameArrayRange(range, arrayRange)) {
        newCells.push({ cell: { ...cell, arrayRange: range }, position });
      }
      if (range) {
        forEachPosition(range, (filled) => {
          filledKeys.add(getKey(filled));

          const value = getValue(sheet.id, filled);

          if (
            value !== undefined &&
            !sheet.rows.get(filled.row)?.cells.has(filled.column)
          ) {
            const styleIndex =
              sheet.rows.get(filled.row)?.styleIndex ??
              sheet.columns.get(filled.column)?.styleIndex ??
              0;

            newCells.push({ cell: { styleIndex, value }, position: filled });
          }
        });
      }
    }),
  );

  return {
    hasDynamic: dynamicKeys.size > 0,
    isDynamic: (position) => dynamicKeys.has(getKey(position)),
    isFilled: (position) => filledKeys.has(getKey(position)),
    sheet: newCells.length > 0 ? addCells(sheet, newCells) : sheet,
  };
}

function addCells(
  sheet: Sheet,
  newCells: readonly { cell: Cell; position: Position }[],
): Sheet {
  const rows = new Map(sheet.rows);

  newCells.forEach(({ cell, position: { column, row } }) => {
    const cells = new Map(rows.get(row)?.cells);
    cells.set(column, cell);
    rows.set(row, { ...rows.get(row), cells });
  });
  return { ...sheet, rows };
}

function forEachPosition(
  { bottom, left, right, top }: Range,
  callback: (position: Position) => void,
): void {
  for (let row = top; row <= bottom; row++) {
    for (let column = left; column <= right; column++) {
      callback({ column, row });
    }
  }
}

function getKey({ column, row }: Position): string {
  return `${column},${row}`;
}
