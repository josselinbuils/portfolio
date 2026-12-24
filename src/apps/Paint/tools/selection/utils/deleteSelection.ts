import { type ToolListenerData } from '../../../types/ToolDescriptor';
import { getCanvasContext } from '../../../utils/getCanvasContext';
import { useSelectionStore } from '../useSelectionStore';
import { liftDropped } from './liftDropped';
import { toPath } from './toPath';

export function deleteSelection(data: ToolListenerData): void {
  const { mainCanvas, snapshot } = data;
  const { selection } = useSelectionStore.getState();

  if (!selection || liftDropped(data)) {
    return;
  }

  snapshot();

  const context = getCanvasContext(mainCanvas);

  context.save();
  context.globalCompositeOperation = 'destination-out';
  context.fillStyle = '#000';
  context.fill(toPath(selection));
  context.restore();
}
