import { type useCADStore } from './useCADStore';

type CADState = ReturnType<typeof useCADStore.getState>;

/** Whether a click does something else than selecting. */
export function isUsingTool({
  draft,
  isPickingPlane,
  isSectionOpen,
  measurement,
  paintedBodyId,
  printedBodyId,
}: CADState): boolean {
  return (
    draft !== undefined ||
    isPickingPlane ||
    isSectionOpen ||
    measurement !== undefined ||
    paintedBodyId !== undefined ||
    printedBodyId !== undefined
  );
}
