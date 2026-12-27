import {
  type CellChange,
  forEachCell,
  setCells,
  updateSheet,
} from '../store/utils/cells';
import { type PivotTable } from '../types/PivotTable';
import { type Workbook } from '../types/Workbook';
import { getPivotRanges } from './areas';

/** Removes pivot tables with their cells. */
export function removePivots(
  workbook: Workbook,
  isRemoved: (pivot: PivotTable) => boolean,
): Workbook {
  const { pivots = [] } = workbook;
  const removedPivots = pivots.filter(isRemoved);

  return removedPivots.length === 0
    ? workbook
    : removedPivots.reduce<Workbook>(
        (result, pivot) =>
          updateSheet(result, pivot.sheetId, (sheet) => {
            const changes: CellChange[] = [];

            getPivotRanges(pivot).forEach((range) =>
              forEachCell(sheet, range, (_, position) =>
                changes.push({ cell: undefined, position }),
              ),
            );
            return setCells(sheet, changes);
          }),
        { ...workbook, pivots: pivots.filter((pivot) => !isRemoved(pivot)) },
      );
}
