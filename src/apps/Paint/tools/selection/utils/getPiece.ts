import { type ToolListenerData } from '../../../types/ToolDescriptor';
import { getCanvasContext } from '../../../utils/getCanvasContext';
import { type Selection } from '../useSelectionStore';

/** Returns the content of the selection, in its shape. */
export function getPiece(
  { getRevision, mainCanvas }: ToolListenerData,
  { dropped, height, outline, width, x, y }: Selection,
): HTMLCanvasElement {
  if (dropped?.revision === getRevision()) {
    return dropped.piece;
  }

  const piece = document.createElement('canvas');

  piece.height = height;
  piece.width = width;

  const context = getCanvasContext(piece);

  context.fill(new Path2D(outline));
  context.globalCompositeOperation = 'source-in';
  context.drawImage(mainCanvas, -x, -y);

  return piece;
}
