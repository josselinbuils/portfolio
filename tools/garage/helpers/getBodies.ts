import { useCADStore } from '@/apps/CAD/store/useCADStore';
import { getBodyName } from '@/apps/CAD/utils/features';

import { type NamedBody } from './createRaceNodes';

/** Of the project that is open. */
export function getBodies(): NamedBody[] {
  const { history, scene } = useCADStore.getState();
  const bodies = (scene?.visibleBodies ?? []).map((shownBody) => ({
    ...shownBody,
    name: getBodyName(history.present, shownBody.body.id),
  }));

  if (bodies.length === 0) {
    throw new Error('Open the project of the vehicle in the CAD app first.');
  }
  return bodies;
}
