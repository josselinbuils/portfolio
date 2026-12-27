import { quoteSheetName } from '../../formulas/addresses';
import { mapCorners } from '../../formulas/helpers/corners';
import { replaceTokens } from '../../formulas/helpers/replaceTokens';
import { updateFormulas } from '../../formulas/helpers/updateFormulas';
import {
  type Cell,
  type Range,
  type Sheet,
  type Workbook,
} from '../../types/Workbook';
import {
  type CellChange,
  getCell,
  getStyleIndex,
  getUsedRange,
  updateSheet,
} from '../utils/cells';
import {
  containsRange,
  intersectRanges,
  intersects,
  isInRange,
  movePosition,
  moveRange,
  WHOLE_SHEET,
} from '../utils/ranges';
import { checkAttachments } from './checkAttachments';
import { checkMerges } from './checkMerges';
import { editCells } from './editCells';
import { replaceAttachments } from './replaceAttachments';
import {
  moveSheetRules,
  receiveSheetRules,
  removeSheetRules,
} from './sheetRules';

type Move = {
  distance: { columns: number; rows: number };
  range: Range;
  sourceName: string;
  targetName: string;
};

/** Moves cells to the top left corner of a range, with the references to them. */
export function moveCells(
  workbook: Workbook,
  source: Sheet,
  sourceRange: Range,
  target: Sheet,
  { left, top }: Range,
): { range: Range; workbook: Workbook } {
  const distance = {
    columns: left - sourceRange.left,
    rows: top - sourceRange.top,
  };
  const range = moveRange(sourceRange, distance);

  if (!containsRange(WHOLE_SHEET, range)) {
    throw new Error('There is not enough room to paste here.');
  }
  if (
    workbook.tables.some(
      (table) =>
        table.sheetId === source.id && containsRange(sourceRange, table.range),
    )
  ) {
    throw new Error('A whole table cannot be moved.');
  }
  const move = {
    distance,
    range: sourceRange,
    sourceName: source.name,
    targetName: target.name,
  };
  const used =
    intersectRanges(sourceRange, {
      ...getUsedRange(source),
      left: 0,
      top: 0,
    }) ?? sourceRange;
  const removals: CellChange[] = [];
  const additions: CellChange[] = [];

  for (let row = used.top; row <= used.bottom; row++) {
    for (let column = used.left; column <= used.right; column++) {
      const position = { column, row };
      const { arrayRange, ...cell }: Partial<Cell> =
        getCell(source, position) ?? {};
      const isWhole = arrayRange && containsRange(sourceRange, arrayRange);

      // A dynamic formula finds by itself the cells that it fills
      if (arrayRange && !isWhole && !cell.isDynamic) {
        throw new Error('A part of an array formula cannot be changed.');
      }
      removals.push({ cell: undefined, position });
      additions.push({
        cell: {
          ...cell,
          ...(isWhole && { arrayRange: moveRange(arrayRange, distance) }),
          styleIndex: getStyleIndex(source, position),
        },
        position: {
          column: column + distance.columns,
          row: row + distance.rows,
        },
      });
    }
  }
  const isMoved = (merge: Range) => containsRange(sourceRange, merge);
  const movedMerges = source.merges
    .filter(isMoved)
    .map((merge) => moveRange(merge, distance));
  checkAttachments(source, sourceRange);
  checkMerges(workbook, target.id, movedMerges);
  const clearedWorkbook = updateSheet(
    editCells(workbook, source.id, removals),
    source.id,
    (sheet) => ({
      ...sheet,
      ...replaceAttachments(sheet, (position) =>
        isInRange(sourceRange, position),
      ),
      merges: sheet.merges.filter((merge) => !isMoved(merge)),
    }),
  );
  const movedWorkbook = updateSheet(
    editCells(clearedWorkbook, target.id, additions),
    target.id,
    (sheet) => ({
      ...sheet,
      ...replaceAttachments(
        sheet,
        (position) => isInRange(range, position),
        source,
        (position) =>
          isInRange(sourceRange, position)
            ? [movePosition(position, distance)]
            : [],
      ),
      merges: [
        ...sheet.merges.filter((merge) => !intersects(merge, range)),
        ...movedMerges,
      ],
    }),
  );

  function getRules(sheet: Sheet, newSheet: Sheet): Partial<Sheet> {
    if (source.id === target.id) {
      return sheet.id === source.id
        ? moveSheetRules(sheet, newSheet, sourceRange, distance)
        : {};
    }
    if (sheet.id === source.id) {
      return removeSheetRules(newSheet, sourceRange);
    }
    return sheet.id === target.id
      ? receiveSheetRules(newSheet, source, sourceRange, distance, (formula) =>
          moveReferences(formula, source.name, target.name, move),
        )
      : {};
  }

  return {
    range,
    workbook: {
      ...movedWorkbook,
      names: movedWorkbook.names.map((name) => ({
        ...name,
        formula: moveReferences(name.formula, '', '', move),
      })),
      sheets: movedWorkbook.sheets.map((sheet) => {
        const newSheet = updateFormulas(sheet, (formula, position) => {
          const hasMoved =
            position !== undefined &&
            sheet.id === target.id &&
            isInRange(range, position);

          return moveReferences(
            formula,
            hasMoved ? source.name : sheet.name,
            sheet.name,
            move,
          );
        });

        return { ...newSheet, ...getRules(sheet, newSheet) };
      }),
    },
  };
}

/** The sheet of a formula is the one where it was, then the one where it is. */
export function moveReferences(
  formula: string,
  previousSheetName: string,
  sheetName: string,
  { distance, range: movedRange, sourceName, targetName }: Move,
): string {
  return replaceTokens(formula, ({ range, sheetName: written, text }) => {
    if (!range) {
      return;
    }
    const referredName = written ?? previousSheetName;
    const isMoved =
      isSameName(referredName, sourceName) && containsRange(movedRange, range);

    if (
      !isMoved &&
      (written !== undefined || isSameName(previousSheetName, sheetName))
    ) {
      return;
    }
    const newName = isMoved ? targetName : referredName;
    const address = text.slice(text.lastIndexOf('!') + 1);
    const newAddress = isMoved
      ? mapCorners(address, (corners) =>
          corners.map((corner) => ({
            ...corner,
            column:
              corner.column === undefined
                ? undefined
                : corner.column + distance.columns,
            row:
              corner.row === undefined ? undefined : corner.row + distance.rows,
          })),
        )
      : address;

    return isSameName(newName, sheetName) && written === undefined
      ? newAddress
      : `${quoteSheetName(newName)}!${newAddress}`;
  });
}

function isSameName(name: string, other: string): boolean {
  return name.toLowerCase() === other.toLowerCase();
}
