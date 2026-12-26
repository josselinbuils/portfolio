import { getCanvasContext } from '../../../utils/getCanvasContext';
import { useSelectionStore } from '../useSelectionStore';

/** Returns the smallest part of the image that contains the selection, if any. */
export function cutSelectedArea(
  mainCanvas: HTMLCanvasElement,
): ImageData | undefined {
  const { selection } = useSelectionStore.getState();

  if (!selection) {
    return;
  }
  // A selection can go out of the image
  const x = Math.max(selection.x, 0);
  const y = Math.max(selection.y, 0);
  const height =
    Math.min(selection.y + selection.height, mainCanvas.height) - y;
  const width = Math.min(selection.x + selection.width, mainCanvas.width) - x;

  if (height > 0 && width > 0) {
    return getCanvasContext(mainCanvas).getImageData(x, y, width, height);
  }
}
