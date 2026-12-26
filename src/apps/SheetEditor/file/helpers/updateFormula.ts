import { quoteSheetName } from '../../formulas/addresses';
import { mapCorners } from '../../formulas/helpers/corners';
import { replaceTokens } from '../../formulas/helpers/replaceTokens';
import { type StructureChange } from '../../types/Workbook';
import { moveRange } from './changes';

/** What happened to a sheet since the file was opened. */
export type SheetUpdate = {
  changes: readonly StructureChange[];
  /** Undefined if it was removed. */
  name: string | undefined;
};

/** By name in the file, in lowercase. */
export type SheetUpdates = ReadonlyMap<string, SheetUpdate>;

export function hasUpdates(updates: SheetUpdates): boolean {
  return updates
    .entries()
    .some(
      ([oldName, { changes, name }]) =>
        changes.length > 0 || name?.toLowerCase() !== oldName,
    );
}

/** For the formulas that the app does not know, as they are in the file. */
export function updateFormula(
  formula: string,
  updates: SheetUpdates,
  /** Of the sheet that has the formula, if the references can omit it. */
  homeName = '',
): string {
  return replaceTokens(formula, ({ sheetName, text, type }) => {
    const update = updates.get((sheetName ?? homeName).toLowerCase());
    // An error can end with an exclamation mark
    const start =
      sheetName === undefined ? 0 : text.lastIndexOf('!', text.length - 2) + 1;

    if (!update) {
      return undefined;
    }
    if (sheetName !== undefined && update.name === undefined) {
      return '#REF!';
    }
    const prefix =
      sheetName === undefined || update.name === sheetName
        ? text.slice(0, start)
        : `${quoteSheetName(update.name ?? '')}!`;

    return (
      prefix +
      (type === 'reference'
        ? moveReference(text.slice(start), update.changes)
        : text.slice(start))
    );
  });
}

function moveReference(
  reference: string,
  changes: readonly StructureChange[],
): string {
  return mapCorners(reference, (corners) => {
    const [start] = corners;
    const end = corners.at(-1) ?? start;
    const range = moveRange(
      {
        bottom: end.row ?? 0,
        left: start.column ?? 0,
        right: end.column ?? 0,
        top: start.row ?? 0,
      },
      changes.filter(
        ({ axis }) => (axis === 'row' ? start.row : start.column) !== undefined,
      ),
    );

    return range
      ? corners.map((corner, index) => ({
          ...corner,
          column:
            corner.column === undefined
              ? undefined
              : index === 0
                ? range.left
                : range.right,
          row:
            corner.row === undefined
              ? undefined
              : index === 0
                ? range.top
                : range.bottom,
        }))
      : undefined;
  });
}
