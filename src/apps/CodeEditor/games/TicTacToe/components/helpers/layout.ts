import { type Position } from '@/platform/interfaces/Position';

export const VIEW_SIZE = 184;

/** Middle of a mark, drawn for a cell of a 3×3 grid. */
const MARK_CENTER = { x: 24.5, y: 22.5 };

/** Positions of the lines between the cells. */
export function getLinePositions(size: number): number[] {
  return size === 3
    ? [60, 122]
    : Array.from(
        { length: size - 1 },
        (_, index) => ((index + 1) * VIEW_SIZE) / size,
      );
}

export function getMarkTransform(
  { x, y }: Position<number>,
  size: number,
): string {
  if (size === 3) {
    return `translate(${5.52 + x * 62.56} ${5.52 + y * 62.56})`;
  }
  const cellSize = VIEW_SIZE / size;
  const scale = 3 / size;

  return `translate(${(x + 0.5) * cellSize - MARK_CENTER.x * scale} ${
    (y + 0.5) * cellSize - MARK_CENTER.y * scale
  }) scale(${scale})`;
}
