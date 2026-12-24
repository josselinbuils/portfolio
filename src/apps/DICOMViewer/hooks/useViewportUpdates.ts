import { useLayoutEffect, useReducer } from 'preact/hooks';

import { type Viewport } from '../models/Viewport';

/** Renders the component again each time the viewport or its camera changes. */
export function useViewportUpdates(viewport: Viewport): void {
  const [, update] = useReducer((count: number) => count + 1, 0);

  useLayoutEffect(() => {
    // The viewport may have received its size before the subscription
    update(undefined);
    return viewport.onUpdate.subscribe(update);
  }, [viewport]);
}
