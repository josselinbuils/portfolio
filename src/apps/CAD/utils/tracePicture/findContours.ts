import { type Point2 } from '../../types/Feature';
import { type Field } from './createField';

const LEVEL = 0.5;

/**
 * Closed lines around what is above the middle level, in pixels, placed between
 * the centers of the pixels as their values tell (marching squares).
 */
export function findContours({ height, values, width }: Field): Point2[][] {
  const columnCount = width + 2;
  const getValue = (x: number, y: number) =>
    x >= 0 && x < width && y >= 0 && y < height ? values[y * width + x] : 0;
  const points = new Map<number, Point2>();
  /** From each crossed edge to the next one. */
  const nextEdges = new Map<number, number>();

  function addEdge([x, y]: Point2, [otherX, otherY]: Point2): number {
    const isHorizontal = y === otherY;
    const left = Math.min(x, otherX);
    const top = Math.min(y, otherY);
    // The outside of the picture has negative positions
    const edge =
      2 * ((top + 1) * columnCount + left + 1) + (isHorizontal ? 0 : 1);

    if (!points.has(edge)) {
      const value = getValue(left, top);
      const otherValue = isHorizontal
        ? getValue(left + 1, top)
        : getValue(left, top + 1);
      const ratio = (LEVEL - value) / (otherValue - value);

      points.set(
        edge,
        isHorizontal ? [left + ratio, top] : [left, top + ratio],
      );
    }
    return edge;
  }

  for (let y = -1; y < height; y++) {
    for (let x = -1; x < width; x++) {
      const corners: Point2[] = [
        [x, y],
        [x + 1, y],
        [x + 1, y + 1],
        [x, y + 1],
      ];
      const cornerValues = corners.map((corner) => getValue(...corner));
      const areIn = cornerValues.map((value) => value > LEVEL);

      if (areIn.every((isIn) => isIn === areIn[0])) {
        continue;
      }
      const getSides = (isLeaving: boolean) =>
        areIn.flatMap((isIn, index) =>
          isIn === isLeaving && areIn[(index + 1) % 4] !== isLeaving
            ? [index]
            : [],
        );
      const entrances = getSides(false);
      const isLinked =
        cornerValues.reduce((sum, value) => sum + value, 0) / 4 > LEVEL;

      for (const exit of getSides(true)) {
        // Around the outside when the two corners that are in are linked, otherwise around each one
        const after = entrances.find((side) => side > exit) ?? entrances[0];
        const before =
          entrances.findLast((side) => side < exit) ?? entrances.at(-1)!;
        const entrance = isLinked ? after : before;

        nextEdges.set(
          addEdge(corners[exit], corners[(exit + 1) % 4]),
          addEdge(corners[entrance], corners[(entrance + 1) % 4]),
        );
      }
    }
  }

  const contours: Point2[][] = [];

  for (const start of nextEdges.keys()) {
    const contour: Point2[] = [];
    let edge: number | undefined = start;

    while (edge !== undefined) {
      const next = nextEdges.get(edge);

      if (next !== undefined) {
        contour.push(points.get(edge)!);
        nextEdges.delete(edge);
      }
      edge = next;
    }
    contours.push(contour);
  }
  return contours;
}
