import { type ToolListenerData } from '../../../types/ToolDescriptor';
import { getCanvasContext } from '../../../utils/getCanvasContext';
import { useSelectionStore } from '../useSelectionStore';

/**
 * Takes the content dropped by the last move back off the image, unless the
 * image has changed since. Returns whether it did.
 */
export function liftDropped({
  getRevision,
  mainCanvas,
  snapshot,
}: ToolListenerData): boolean {
  const { selection } = useSelectionStore.getState();

  if (selection?.dropped?.revision !== getRevision()) {
    return false;
  }

  snapshot();
  getCanvasContext(mainCanvas).putImageData(
    selection.dropped.under,
    selection.x,
    selection.y,
  );
  return true;
}
