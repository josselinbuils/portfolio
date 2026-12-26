export type Position = { x: number; y: number };

/** Between two pixels most of the time. */
export function getExactPositionInCanvas(
  event: MouseEvent,
  canvas: HTMLCanvasElement,
): Position {
  const canvasRect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - canvasRect.left) * (canvas.width / canvasRect.width),
    y: (event.clientY - canvasRect.top) * (canvas.height / canvasRect.height),
  };
}

export function getPositionInCanvas(
  event: MouseEvent,
  canvas: HTMLCanvasElement,
): Position {
  const { x, y } = getExactPositionInCanvas(event, canvas);
  return { x: Math.round(x), y: Math.round(y) };
}
