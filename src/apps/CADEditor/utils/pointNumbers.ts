import { type Point2 } from '../types/Feature';
import { GAP_MAX, isSamePoint } from './sketchEntities';

export type PointNumbers = {
  getNumber: (point: Point2) => number;
  points: Point2[];
};

/** Gives the same number to the points that are the same one, the first one being kept. */
export function createPointNumbers(): PointNumbers {
  const cells = new Map<string, number[]>();
  const points: Point2[] = [];

  return {
    getNumber: (point) => {
      const [column, row] = point.map((value) => Math.floor(value / GAP_MAX));

      for (const x of [column, column - 1, column + 1]) {
        for (const y of [row, row - 1, row + 1]) {
          const found = cells
            .get(`${x},${y}`)
            ?.find((index) => isSamePoint(points[index], point));

          if (found !== undefined) {
            return found;
          }
        }
      }
      const key = `${column},${row}`;
      const index = points.push(point) - 1;
      cells.set(key, [...(cells.get(key) ?? []), index]);

      return index;
    },
    points,
  };
}
