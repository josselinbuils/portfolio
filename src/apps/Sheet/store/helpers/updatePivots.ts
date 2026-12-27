import { isSameValue } from '../../file/helpers/writeRows';
import {
  getPivotRanges,
  isKnownPivot,
  isSamePivot,
  type KnownPivot,
} from '../../pivots/areas';
import { getGroupRefusal } from '../../pivots/dateGroups';
import { drawPivot } from '../../pivots/drawPivot';
import { getSourceKey } from '../../pivots/getSourceKey';
import { findSource, openSource } from '../../pivots/openSource';
import { type OpenedFile } from '../../types/OpenedFile';
import { type PivotDefinition, type PivotTable } from '../../types/PivotTable';
import { type Cell, type Range, type Workbook } from '../../types/Workbook';
import { calculate, getValue } from '../calculator';
import { getContentWidth } from '../geometry';
import { getSheet, updateSheet } from '../utils/cells';
import { intersects } from '../utils/ranges';

/** Enough to know how wide a column has to be. */
const MEASURED_ROWS_MAX = 1000;

/** What the source of each definition was when the cells were written from it. */
const sourceKeys = new WeakMap<PivotDefinition, string>();

export function getPivotRefusal(limit: string | undefined): string {
  return limit === undefined
    ? 'The cells of a pivot table are calculated from its source: change the source, or the table in its panel.'
    : 'The cells of a pivot table cannot be changed here.';
}

/** @throws when it cannot be written. */
export function redrawPivot(workbook: Workbook, pivot: KnownPivot): Workbook {
  const source = openSource(workbook, pivot.definition.source, getValue);
  const newWorkbook = drawPivot(workbook, pivot, source);
  const definition = findSamePivot(newWorkbook, pivot)?.definition;

  if (definition) {
    sourceKeys.set(definition, getSourceKey(definition, source));
  }
  return newWorkbook;
}

/** Reads the sources of the pivot tables of the current document, to see when they change. */
export function rememberPivotSources({ pivots = [], ...rest }: Workbook): void {
  pivots.filter(isKnownPivot).forEach(({ definition }) => {
    if (!sourceKeys.has(definition)) {
      const key = readSourceKey({ ...rest, pivots }, definition);

      if (key !== undefined) {
        sourceKeys.set(definition, key);
      }
    }
  });
}

/**
 * Writes again the pivot tables whose source is not the same after a change.
 * The values of the document are calculated on the way.
 * @throws when the change would damage a pivot table.
 */
export function updatePivots(
  file: OpenedFile,
  previousWorkbook: Workbook,
  workbook: Workbook,
): { message?: string; workbook: Workbook } {
  if (!workbook.pivots?.length && !previousWorkbook.pivots?.length) {
    return { workbook };
  }
  const failedPivots: PivotTable[] = [];
  let message: string | undefined;
  let result = workbook;

  const isOutdated = (pivot: KnownPivot): boolean => {
    const { definition } = pivot;
    const previousDefinition = findSamePivot(
      previousWorkbook,
      pivot,
    )?.definition;
    const previousKey =
      sourceKeys.get(definition) ??
      (previousDefinition && sourceKeys.get(previousDefinition));
    const key = readSourceKey(result, definition);

    if (key !== undefined && key === previousKey) {
      sourceKeys.set(definition, key);
    }
    return pivot.isOutdated === true || key !== previousKey;
  };

  checkPivots(previousWorkbook, workbook);
  calculate({ file, workbook });

  // One can be the source of another one
  for (let pass = 0; pass < (workbook.pivots?.length ?? 0); pass++) {
    const outdatedPivots = (result.pivots ?? [])
      .filter(isKnownPivot)
      .filter((pivot) => !failedPivots.includes(pivot) && isOutdated(pivot));

    for (const pivot of outdatedPivots) {
      try {
        result = redrawPivot(result, pivot);
        message ??= getGroupLoss(
          pivot,
          findSamePivot(result, pivot)?.definition,
        );
        calculate({ file, workbook: result });
      } catch (error) {
        const failedPivot = { ...pivot, isOutdated: true };
        message = `A pivot table could not be updated. ${(error as Error).message}`;
        failedPivots.push(failedPivot);
        result = {
          ...result,
          pivots: result.pivots?.map((item) =>
            item === pivot ? failedPivot : item,
          ),
        };
      }
    }
    if (outdatedPivots.length === 0) {
      break;
    }
  }
  return { message, workbook: fitPivots(previousWorkbook, workbook, result) };
}

/** @throws when cells of a pivot table changed, or when one has lost its source. */
function checkPivots(previousWorkbook: Workbook, workbook: Workbook): void {
  for (const pivot of workbook.pivots ?? []) {
    const { definition, limit } = pivot;

    if (definition && !findSource(workbook, definition.source)) {
      throw new Error(
        'This is the source of a pivot table, which has to be deleted first.',
      );
    }
    if (
      previousWorkbook.pivots?.includes(pivot) &&
      getPivotRanges(pivot).some((range) =>
        hasChanged(previousWorkbook, workbook, pivot.sheetId, range),
      )
    ) {
      throw new Error(getPivotRefusal(limit));
    }
  }
}

function findSamePivot(
  { pivots }: Workbook,
  pivot: PivotTable,
): PivotTable | undefined {
  return pivots?.find((item) => isSamePivot(item, pivot));
}

/** Gives the columns the width of what was written. They only shrink when the fields change. */
function fitPivots(
  previousWorkbook: Workbook,
  changedWorkbook: Workbook,
  workbook: Workbook,
): Workbook {
  return (workbook.pivots ?? []).reduce((result, pivot) => {
    const { lines, range, sheetId } = pivot;
    const previousLines = findSamePivot(previousWorkbook, pivot)?.lines;

    if (lines === previousLines) {
      return result;
    }
    const canShrink =
      findSamePivot(changedWorkbook, pivot)?.lines !== previousLines;

    return updateSheet(result, sheetId, (sheet) => {
      const columns = new Map(sheet.columns);

      for (let column = range.left; column <= range.right; column++) {
        const { defaultColumnWidth } = sheet;
        const { width = defaultColumnWidth, ...rest } =
          columns.get(column) ?? {};
        let newWidth = canShrink ? defaultColumnWidth : width;

        for (
          let { top: row } = range;
          row <= Math.min(range.bottom, range.top + MEASURED_ROWS_MAX);
          row++
        ) {
          newWidth = Math.max(
            newWidth,
            getContentWidth(result, sheet, { column, row }),
          );
        }
        columns.set(column, { ...rest, width: newWidth });
      }
      return { ...sheet, columns };
    });
  }, workbook);
}

/** Tells that dates can no longer be gathered, unless their column is gone. */
function getGroupLoss(
  { definition }: KnownPivot,
  newDefinition: PivotDefinition | undefined,
): string | undefined {
  const lostGroup = definition.dateGroups.find(
    ({ column }) =>
      newDefinition?.columnNames.includes(column) &&
      !newDefinition.dateGroups.some((group) => group.column === column),
  );

  return (
    lostGroup &&
    `${getGroupRefusal(lostGroup.column)} The table shows its values instead.`
  );
}

/** Whether what the cells contain is not the same, whatever their style. */
function hasChanged(
  previousWorkbook: Workbook,
  workbook: Workbook,
  sheetId: string,
  range: Range,
): boolean {
  const previousSheet = getSheet(previousWorkbook, sheetId);
  const sheet = getSheet(workbook, sheetId);
  const isMerged = sheet.merges.some(
    (merge) =>
      !previousSheet.merges.includes(merge) && intersects(merge, range),
  );

  if (sheet.rows === previousSheet.rows) {
    return isMerged;
  }
  for (let row = range.top; row <= range.bottom; row++) {
    const cells = sheet.rows.get(row)?.cells;
    const previousCells = previousSheet.rows.get(row)?.cells;

    if (cells !== previousCells) {
      for (let column = range.left; column <= range.right; column++) {
        if (!hasSameContent(cells?.get(column), previousCells?.get(column))) {
          return true;
        }
      }
    }
  }
  return isMerged;
}

function hasSameContent(
  cell: Cell | undefined,
  previousCell: Cell | undefined,
): boolean {
  return (
    cell?.formula === previousCell?.formula &&
    isSameValue(cell?.value, previousCell?.value)
  );
}

/** Nothing if the source cannot be read. */
function readSourceKey(
  workbook: Workbook,
  definition: PivotDefinition,
): string | undefined {
  try {
    return getSourceKey(
      definition,
      openSource(workbook, definition.source, getValue),
    );
  } catch {
    return undefined;
  }
}
