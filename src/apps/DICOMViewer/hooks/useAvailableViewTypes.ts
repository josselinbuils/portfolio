import { useLayoutEffect, useReducer } from 'preact/hooks';

import { type ViewType } from '../interfaces/ViewType';
import { type Dataset } from '../models/Dataset';
import { getAvailableViewTypes } from '../utils/getAvailableViewTypes';

/** Some views are only available once the volume has been analyzed. */
export function useAvailableViewTypes(dataset: Dataset): ViewType[] {
  const [, update] = useReducer((count: number) => count + 1, 0);

  useLayoutEffect(
    () => dataset.onContrastUpdate.subscribe(() => update(undefined)),
    [dataset],
  );

  return getAvailableViewTypes(dataset);
}
