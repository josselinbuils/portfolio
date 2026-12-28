import { type Rect } from '../../components/Grid/helpers/view';

/** Cuts an area into tiles whose surfaces follow the values, given from the largest one, and that are as square as possible. */
export function squarify(values: readonly number[], area: Rect): Rect[] {
  const tiles: Rect[] = [];
  const room = { ...area };
  let left = values.reduce((sum, value) => sum + value, 0);

  while (tiles.length < values.length) {
    const start = tiles.length;
    const isColumn = room.width >= room.height;
    const length = isColumn ? room.height : room.width;
    const ratio = (room.width * room.height) / left;
    let count = 0;
    let sum = 0;
    let worst = Infinity;

    // The tiles share the shortest side as long as it makes them more square
    while (start + count < values.length) {
      const nextSum = sum + values[start + count];
      const thickness = (nextSum * ratio) / length;
      const nextWorst = Math.max(
        (values[start] * ratio) / thickness ** 2,
        thickness ** 2 / (values[start + count] * ratio),
      );

      if (nextWorst > worst) {
        break;
      }
      worst = nextWorst;
      sum = nextSum;
      count++;
    }
    if (count === 0) {
      break;
    }
    const thickness = (sum * ratio) / length;
    let place = isColumn ? room.y : room.x;

    for (const value of values.slice(start, start + count)) {
      const size = (value * ratio) / thickness;

      tiles.push(
        isColumn
          ? { height: size, width: thickness, x: room.x, y: place }
          : { height: thickness, width: size, x: place, y: room.y },
      );
      place += size;
    }
    if (isColumn) {
      room.width -= thickness;
      room.x += thickness;
    } else {
      room.height -= thickness;
      room.y += thickness;
    }
    left -= sum;
  }
  return tiles;
}
