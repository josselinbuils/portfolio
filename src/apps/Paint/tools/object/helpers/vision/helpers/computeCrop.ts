export type Rect = { height: number; width: number; x: number; y: number };

/**
 * Returns the square centered on the selection that shows three times its size,
 * kept in the canvas and cut when the canvas is smaller.
 */
export function computeCrop(
  selection: Rect,
  canvas: { height: number; width: number },
  minSize: number,
): Rect {
  const size = Math.max(
    minSize,
    3 * Math.max(selection.width, selection.height),
  );
  const height = Math.min(size, canvas.height);
  const width = Math.min(size, canvas.width);

  return {
    height,
    width,
    x: place(selection.x + selection.width / 2, width, canvas.width),
    y: place(selection.y + selection.height / 2, height, canvas.height),
  };
}

function place(center: number, size: number, canvasSize: number): number {
  return Math.max(
    0,
    Math.min(canvasSize - size, Math.round(center - size / 2)),
  );
}
