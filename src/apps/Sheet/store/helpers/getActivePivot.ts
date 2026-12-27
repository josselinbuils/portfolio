import { findPivot } from '../../pivots/areas';
import { type PivotTable } from '../../types/PivotTable';
import { getSelection } from '../documentActions';
import { type SheetState } from '../useSheetStore';

/** Pivot table of the active cell. */
export function getActivePivot(state: SheetState): PivotTable | undefined {
  return findPivot(
    state.history.present.workbook,
    state.sheetId,
    getSelection(state).active,
  );
}
