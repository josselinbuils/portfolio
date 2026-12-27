import { useEffect, useRef } from 'preact/hooks';

import { getActivePivot } from '../store/helpers/getActivePivot';
import { useSheetStore } from '../store/useSheetStore';
import { type PivotTable } from '../types/PivotTable';

/** Where the panel would cover the cells. */
const SMALL_SCREEN = '(pointer: coarse), (max-width: 500px)';

/** Pivot table to set in the panel, which opens the first time that one is selected. */
export function useShownPivot(): PivotTable | undefined {
  const hasOpenedRef = useRef(false);
  const panel = useSheetStore((state) => state.panel);
  const pivot = useSheetStore(getActivePivot);
  const hasPivot = pivot !== undefined;

  useEffect(() => {
    if (panel === 'pivot') {
      hasOpenedRef.current = true;
    } else if (
      hasPivot &&
      !panel &&
      !hasOpenedRef.current &&
      !matchMedia(SMALL_SCREEN).matches
    ) {
      useSheetStore.setState({ panel: 'pivot' });
    }
  }, [hasPivot, panel]);

  return panel === 'pivot' ? pivot : undefined;
}
