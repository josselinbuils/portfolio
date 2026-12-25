import { type ToolListenerData } from '../../../types/ToolDescriptor';
import { getCanvasContext } from '../../../utils/getCanvasContext';
import { type Selection, useSelectionStore } from '../useSelectionStore';
import { clearSelection } from './clearSelection';
import { liftDropped } from './liftDropped';
import { toPath } from './toPath';

/** Makes everything transparent except the selection. */
export function cutOutSelection(data: ToolListenerData): void {
  const { selection } = useSelectionStore.getState();

  if (selection) {
    erase(data, selection, 'destination-in');
    clearSelection();
  }
}

export function deleteSelection(data: ToolListenerData): void {
  const { selection } = useSelectionStore.getState();

  if (selection && !liftDropped(data)) {
    erase(data, selection, 'destination-out');
  }
}

function erase(
  { mainCanvas, snapshot }: ToolListenerData,
  selection: Selection,
  operation: 'destination-in' | 'destination-out',
): void {
  snapshot();

  const context = getCanvasContext(mainCanvas);

  context.save();
  context.globalCompositeOperation = operation;
  context.fillStyle = '#000';
  context.fill(toPath(selection));
  context.restore();
}
