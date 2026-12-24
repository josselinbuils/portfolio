import { useSelectionStore } from '../useSelectionStore';
import { traceMask } from './traceMask';

/** Selects the non-zero pixels of a mask that covers the canvas. */
export function selectMask(mask: Uint8Array, canvasWidth: number): void {
  let minX = canvasWidth;
  let maxX = -1;
  let minY = -1;
  let maxY = -1;

  for (let start = 0; start < mask.length; start += canvasWidth) {
    for (let x = 0; x < canvasWidth; x++) {
      if (mask[start + x]) {
        const y = start / canvasWidth;

        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = minY === -1 ? y : minY;
        maxY = y;
      }
    }
  }

  if (maxY === -1) {
    useSelectionStore.setState({ selection: null });
    return;
  }

  const height = maxY - minY + 1;
  const width = maxX - minX + 1;
  const cropped = new Uint8Array(width * height);

  for (let y = 0; y < height; y++) {
    const start = (minY + y) * canvasWidth + minX;

    cropped.set(mask.subarray(start, start + width), y * width);
  }

  useSelectionStore.setState({
    selection: {
      height,
      outline: traceMask(cropped, width, height),
      width,
      x: minX,
      y: minY,
    },
  });
}
