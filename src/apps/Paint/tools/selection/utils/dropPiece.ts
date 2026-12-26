import { type ToolListenerData } from '../../../types/ToolDescriptor';
import { getCanvasContext } from '../../../utils/getCanvasContext';
import { type Selection } from '../useSelectionStore';

/** Draws the piece where the selection is, and returns the selection that can lift it. */
export function dropPiece(
  { getRevision, mainCanvas }: ToolListenerData,
  piece: HTMLCanvasElement,
  selection: Selection,
): Selection {
  const context = getCanvasContext(mainCanvas);
  const { height, width, x, y } = selection;
  const under = context.getImageData(x, y, width, height);

  context.drawImage(piece, x, y);

  return { ...selection, dropped: { piece, revision: getRevision(), under } };
}
