import { type Body } from '../types/Model';
import { isVisible } from '../utils/features';
import { type useCADStore } from './useCADStore';

type CADState = ReturnType<typeof useCADStore.getState>;

export function getVisibleBodies({
  history,
  model,
  toggledIds,
}: CADState): Body[] {
  return (model?.bodies ?? []).filter(({ id }) =>
    isVisible(history.present, toggledIds, id),
  );
}
