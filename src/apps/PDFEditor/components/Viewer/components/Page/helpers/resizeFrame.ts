import { type Frame, type Point } from '../../../../../types/Geometry';
import { toPagePoint } from '../../../../../utils/frames';

/** Part of the width and of the height where it is: 0, 0.5 or 1. */
export type Handle = Point;

/** In points. */
const SIZE_MIN = 4;

/** `delta` is along the sides of the frame. The opposite side or corner stays in place. */
export function resizeFrame(
  frame: Frame,
  handle: Handle,
  delta: Point,
  keepsRatio: boolean,
): Frame {
  let height = resize(frame.height, handle.y, delta.y);
  let width = resize(frame.width, handle.x, delta.x);

  if (keepsRatio && frame.height > 0 && frame.width > 0) {
    const scale = Math.max(height / frame.height, width / frame.width);
    height = frame.height * scale;
    width = frame.width * scale;
  }
  return {
    ...frame,
    ...toPagePoint(frame, {
      x: handle.x === 0 ? frame.width - width : 0,
      y: handle.y === 0 ? frame.height - height : 0,
    }),
    height,
    width,
  };
}

function resize(size: number, part: number, delta: number): number {
  return part === 0.5
    ? size
    : Math.max(size + (part === 0 ? -delta : delta), SIZE_MIN);
}
