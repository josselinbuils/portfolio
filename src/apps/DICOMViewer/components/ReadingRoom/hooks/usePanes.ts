import { useLayoutEffect, useReducer, useState } from 'preact/hooks';

import { type ViewType } from '../../../interfaces/ViewType';
import { Viewport } from '../../../models/Viewport';
import { V } from '../../../utils/math/Vector';
import { getPoint, moveToPosition } from '../../../utils/slices';

const SHARED_PROPERTIES: string[] = [
  'lutComponents',
  'windowCenter',
  'windowWidth',
] satisfies (keyof Viewport)[];

/**
 * An oblique viewport comes first, before the straight planes linked to it. Any
 * other one is alone. Renders the component again each time a pane changes.
 */
export function usePanes(viewport: Viewport): Viewport[] {
  const [panes, setPanes] = useState(() => createPanes(viewport));
  const [, update] = useReducer((count: number) => count + 1, 0);

  if (
    !panes.includes(viewport) ||
    // Once turned, or straight again
    (panes[0].viewType === 'oblique') !== panes.length > 1
  ) {
    setPanes(createPanes(viewport));
  }

  useLayoutEffect(() => {
    const unsubscribes = panes.map((pane) =>
      pane.onUpdate.subscribe((key) => {
        if (SHARED_PROPERTIES.includes(key)) {
          for (const otherPane of panes) {
            Object.assign(otherPane, { [key]: pane[key as keyof Viewport] });
          }
        }
        update(undefined);
      }),
    );
    // The panes may have received their size before the subscription
    update(undefined);

    return () => unsubscribes.forEach((unsubscribe) => unsubscribe());
  }, [panes]);

  return panes;
}

function createPanes(viewport: Viewport): Viewport[] {
  if (viewport.viewType !== 'oblique') {
    return [viewport];
  }
  const { dataset, lutComponents, windowCenter, windowWidth } = viewport;
  const point = getPoint(viewport);
  const planes = (['axial', 'coronal', 'sagittal'] satisfies ViewType[]).map(
    (viewType) =>
      Viewport.create(dataset, viewType).clone({
        lutComponents,
        windowCenter,
        windowWidth,
      }),
  );

  for (const plane of planes) {
    moveToPosition(plane, V(point).dot(plane.camera.getDirection()));
  }
  return [viewport, ...planes];
}
