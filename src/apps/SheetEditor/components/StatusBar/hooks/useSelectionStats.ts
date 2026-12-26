import { useEffect, useState } from 'preact/hooks';

import { getValue } from '../../../store/calculator';
import { getActiveSheet, getSelection } from '../../../store/documentActions';
import { useSheetStore } from '../../../store/useSheetStore';
import { forEachCell } from '../../../store/utils/cells';
import { isInRange, isSingleCell } from '../../../store/utils/ranges';
import { type Range, type Sheet } from '../../../types/Workbook';

export type SelectionStats = {
  /** Filled cells. */
  count: number;
  numberCount: number;
  sum: number;
};

const QUIET_MS = 80;

/** Of several selected cells, once the selection no longer changes. */
export function useSelectionStats(): SelectionStats | undefined {
  const { ranges } = useSheetStore(getSelection);
  const sheet = useSheetStore(getActiveSheet);
  const workbook = useSheetStore(({ history }) => history.present.workbook);
  const [stats, setStats] = useState<SelectionStats>();

  useEffect(() => {
    const timeout = setTimeout(
      () =>
        setStats(
          ranges.length > 1 || !isSingleCell(ranges[0])
            ? getStats(sheet, ranges)
            : undefined,
        ),
      QUIET_MS,
    );

    return () => clearTimeout(timeout);
    // The values can change with the ones of another sheet
  }, [ranges, sheet, workbook]);

  return stats;
}

function getStats(sheet: Sheet, ranges: readonly Range[]): SelectionStats {
  const stats = { count: 0, numberCount: 0, sum: 0 };

  ranges.forEach((range, index) =>
    forEachCell(sheet, range, (_cell, position) => {
      const value = getValue(sheet.id, position);

      if (
        value === undefined ||
        ranges
          .slice(0, index)
          .some((previousRange) => isInRange(previousRange, position))
      ) {
        return;
      }
      stats.count++;

      if (typeof value === 'number') {
        stats.numberCount++;
        stats.sum += value;
      }
    }),
  );
  return stats;
}
