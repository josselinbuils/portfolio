const DIRECTIONS = [
  [1, 0],
  [0, 1],
  [1, 1],
  [-1, 1],
];

/** @returns The cell indexes of every line of a square grid. */
export function getLines(size: number, inARow: number): number[][] {
  const lines: number[][] = [];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      for (const [dx, dy] of DIRECTIONS) {
        const endX = x + dx * (inARow - 1);
        const endY = y + dy * (inARow - 1);

        if (endX >= 0 && endX < size && endY < size) {
          lines.push(
            Array.from(
              { length: inARow },
              (_, i) => (y + dy * i) * size + x + dx * i,
            ),
          );
        }
      }
    }
  }
  return lines;
}
