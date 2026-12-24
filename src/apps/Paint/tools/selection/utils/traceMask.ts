const RIGHT = 0;
const DOWN = 1;
const LEFT = 2;
const UP = 3;

/**
 * Traces the contour of a pixel mask as an SVG path: one clockwise loop per
 * region, one counter-clockwise loop per hole.
 *
 * Each selected pixel gives a clockwise edge on each side it does not share. An
 * edge is a bit on the vertex it leaves, so that two regions touching at a
 * corner keep their own edges.
 */
export function traceMask(
  mask: Uint8Array,
  width: number,
  height: number,
): string {
  const stride = width + 1;
  const steps = [1, stride, -1, -stride];
  const edges = new Uint8Array(stride * (height + 1));

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pixel = y * width + x;

      if (!mask[pixel]) {
        continue;
      }
      const topLeft = y * stride + x;

      if (y === 0 || !mask[pixel - width]) {
        edges[topLeft] |= 1 << RIGHT;
      }
      if (x === width - 1 || !mask[pixel + 1]) {
        edges[topLeft + 1] |= 1 << DOWN;
      }
      if (y === height - 1 || !mask[pixel + width]) {
        edges[topLeft + stride + 1] |= 1 << LEFT;
      }
      if (x === 0 || !mask[pixel - 1]) {
        edges[topLeft + stride] |= 1 << UP;
      }
    }
  }

  const path: string[] = [];

  for (let start = 0; start < edges.length; start++) {
    while (edges[start]) {
      let direction = [RIGHT, DOWN, LEFT, UP].find(
        (candidate) => edges[start] & (1 << candidate),
      )!;
      let vertex = start;

      path.push(`M${start % stride} ${Math.floor(start / stride)}`);

      do {
        edges[vertex] &= ~(1 << direction);
        vertex += steps[direction];

        // Right turn first, to go round a region without entering its neighbour
        const next = [direction + 1, direction, direction + 3]
          .map((candidate) => candidate % 4)
          .find((candidate) => edges[vertex] & (1 << candidate));

        if (next !== undefined && next !== direction && vertex !== start) {
          path.push(
            direction === RIGHT || direction === LEFT
              ? `H${vertex % stride}`
              : `V${Math.floor(vertex / stride)}`,
          );
          direction = next;
        }
      } while (vertex !== start);

      path.push('Z');
    }
  }

  return path.join('');
}
