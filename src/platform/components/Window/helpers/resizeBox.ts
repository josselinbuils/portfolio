import { type Size } from '@/platform/interfaces/Size';

export type Box<T = number> = Record<'height' | 'left' | 'top' | 'width', T>;

export type ResizeLimits = {
  area: Size;
  /** Ratio of the content, inside a frame that keeps its size. */
  content?: { frame: Size; ratio: number };
  maxHeight?: number;
  maxWidth?: number;
  minHeight: number;
  minWidth: number;
};

/**
 * Moves the sides of a box, the other ones stay in place.
 * @param directions -1 moves the left or the top side, 1 the right or the bottom one.
 */
export function resizeBox(
  box: Box,
  directions: { x: number; y: number },
  distance: { x: number; y: number },
  limits: ResizeLimits,
): Box {
  const { area, content } = limits;
  const right = box.left + box.width;
  const bottom = box.top + box.height;
  const roomX = directions.x < 0 ? box.left : area.width - right;
  const roomY = directions.y < 0 ? box.top : area.height - bottom;

  // A window that fills half of the screen can be under its minimum size
  let minWidth = Math.min(limits.minWidth, box.width);
  let maxWidth = Math.min(
    limits.maxWidth ?? Infinity,
    box.width + Math.max(roomX, 0),
  );
  const minHeight = Math.min(limits.minHeight, box.height);
  const maxHeight = Math.min(
    limits.maxHeight ?? Infinity,
    box.height + Math.max(roomY, 0),
  );
  let width = box.width + distance.x * directions.x;
  let height = Math.round(
    clamp(box.height + distance.y * directions.y, minHeight, maxHeight),
  );

  if (content) {
    const { frame, ratio } = content;
    const getWidth = (forHeight: number) =>
      (forHeight - frame.height) * ratio + frame.width;

    minWidth = Math.max(minWidth, getWidth(minHeight));
    maxWidth = Math.min(maxWidth, getWidth(maxHeight));

    if (directions.x === 0) {
      width = getWidth(height);
    }
  }

  width = Math.round(clamp(width, minWidth, maxWidth));

  if (content) {
    const { frame, ratio } = content;
    height = Math.round((width - frame.width) / ratio) + frame.height;
  }

  return {
    height,
    left: directions.x < 0 ? right - width : box.left,
    top: directions.y < 0 ? bottom - height : box.top,
    width,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, max));
}
