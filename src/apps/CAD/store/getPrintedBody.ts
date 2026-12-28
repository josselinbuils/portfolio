import { type Body } from '../types/Model';
import { getVisibleBodies } from './getVisibleBodies';
import { type useCADStore } from './useCADStore';

type CADState = ReturnType<typeof useCADStore.getState>;

/** The body to check, or the first visible one when it is hidden or gone. */
export function getPrintedBody(state: CADState): Body | undefined {
  const bodies = getVisibleBodies(state);

  return bodies.find(({ id }) => id === state.printedBodyId) ?? bodies.at(0);
}
