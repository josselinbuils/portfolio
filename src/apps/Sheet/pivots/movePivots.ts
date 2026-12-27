import { moveRange } from '../file/helpers/changes';
import { joinRanges } from '../store/utils/ranges';
import { type PivotTable } from '../types/PivotTable';
import { type Range, type StructureChange } from '../types/Workbook';
import { getPivotRanges } from './areas';

/**
 * Follows the rows and columns that are added or removed in a sheet.
 * @throws when they would cut a pivot table, or remove its source.
 */
export function movePivots(
  pivots: readonly PivotTable[],
  sheetId: string,
  changes: readonly StructureChange[],
): PivotTable[] {
  return pivots
    .flatMap((pivot) =>
      pivot.sheetId === sheetId ? (movePivot(pivot, changes) ?? []) : pivot,
    )
    .map((pivot) => moveSource(pivot, sheetId, changes));
}

function getHeight({ bottom, top }: Range): number {
  return bottom - top;
}

function getWidth({ left, right }: Range): number {
  return right - left;
}

/** Undefined if all its cells are removed. */
function movePivot(
  pivot: PivotTable,
  changes: readonly StructureChange[],
): PivotTable | undefined {
  const { range } = pivot;
  const area = getPivotRanges(pivot).reduce(joinRanges);
  const newArea = moveRange(area, changes);

  if (!newArea) {
    return undefined;
  }
  if (
    getHeight(newArea) !== getHeight(area) ||
    getWidth(newArea) !== getWidth(area)
  ) {
    throw new Error(
      'Rows and columns cannot be added or removed inside a pivot table.',
    );
  }
  const rows = newArea.top - area.top;
  const columns = newArea.left - area.left;

  return rows === 0 && columns === 0
    ? pivot
    : {
        ...pivot,
        range: {
          bottom: range.bottom + rows,
          left: range.left + columns,
          right: range.right + columns,
          top: range.top + rows,
        },
      };
}

function moveSource(
  pivot: PivotTable,
  sheetId: string,
  changes: readonly StructureChange[],
): PivotTable {
  const { definition } = pivot;

  if (
    !definition ||
    !('range' in definition.source) ||
    definition.source.sheetId !== sheetId
  ) {
    return pivot;
  }
  const range = moveRange(definition.source.range, changes);

  if (!range) {
    throw new Error(
      'These cells are the source of a pivot table, which has to be deleted first.',
    );
  }
  return {
    ...pivot,
    definition: { ...definition, source: { range, sheetId } },
  };
}
