import { type ToolListenerData } from '../../../types/ToolDescriptor';
import { getCanvasContext } from '../../../utils/getCanvasContext';
import { type Position } from '../../../utils/getPositionInCanvas';
import { useSelectionStore } from '../useSelectionStore';
import { dropPiece } from './dropPiece';
import { placeImage } from './placeImage';
import { toMask } from './toMask';
import { traceMask } from './traceMask';

/** Adds an image over the canvas, selected so that it can be moved at once. */
export function pasteImage(
  image: HTMLImageElement,
  center: Position,
  data: ToolListenerData,
): void {
  const rect = placeImage(
    { height: image.naturalHeight, width: image.naturalWidth },
    center,
    data.mainCanvas,
  );
  const { height, width } = rect;
  const piece = document.createElement('canvas');

  piece.height = height;
  piece.width = width;

  const context = getCanvasContext(piece);

  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, width, height);

  data.snapshot();
  useSelectionStore.setState({
    selection: dropPiece(data, piece, {
      ...rect,
      outline: traceMask(toMask(piece), width, height),
    }),
  });
}
