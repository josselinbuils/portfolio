import { type Body } from '../types/Model';
import { type useCADStore } from './useCADStore';

type CADState = ReturnType<typeof useCADStore.getState>;

/** Bodies that are joined keep their colours until it is confirmed. */
export function getShownBodies({ draft, model }: CADState): Body[] | undefined {
  const feature = draft?.present;

  return (
    (feature?.type === 'combine' && feature.operation === 'join'
      ? model?.pickableBodies
      : undefined) ?? model?.bodies
  );
}
