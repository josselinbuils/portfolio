import { type Size } from '@/platform/interfaces/Size';

import { type Position } from '../../utils/getPositionInCanvas';

/** Largest width of the smooth edge of a line, in pixels. */
const EDGE_WIDTH = 3;

/**
 * Fills the pixels around a point that look like it, and returns the new image.
 * What stops the filling is not crossed, but the color replaced is also changed
 * where it shows through its smooth edges.
 */
export function fillArea(
  source: Uint8ClampedArray,
  { height, width, x, y }: Position & Size,
  color: [number, number, number, number],
  tolerance: number,
): Uint8ClampedArray<ArrayBuffer> {
  const pixelCount = width * height;
  const threshold = tolerance * 4;
  const data = new Uint8ClampedArray(source);
  const start = y * width + x;
  const [r, g, b, alpha] = source.subarray(start * 4);
  // Colors are multiplied by their opacity to be compared and mixed
  const replaced = [r, g, b, 255].map((value) => (value * alpha) / 255);
  const [replacedR, replacedG, replacedB] = replaced;

  /** How much a pixel differs from the color replaced. */
  function getDistance(index: number): number {
    const byte = index * 4;
    const opacity = source[byte + 3] / 255;

    return (
      Math.abs(source[byte] * opacity - replacedR) +
      Math.abs(source[byte + 1] * opacity - replacedG) +
      Math.abs(source[byte + 2] * opacity - replacedB) +
      Math.abs(source[byte + 3] - alpha)
    );
  }

  function getNeighbours(index: number): number[] {
    const column = index % width;
    const neighbours: number[] = [];

    for (const row of [index - width, index, index + width]) {
      if (row >= 0 && row < pixelCount) {
        neighbours.push(row);

        if (column > 0) {
          neighbours.push(row - 1);
        }
        if (column < width - 1) {
          neighbours.push(row + 1);
        }
      }
    }
    return neighbours;
  }

  /** Part of a pixel that is not covered by the line it is at the edge of. */
  function getUncoveredPart(index: number): number {
    const distance = getDistance(index);
    let line = index;
    let lineDistance = distance;

    for (let step = 0; step < EDGE_WIDTH; step++) {
      for (const neighbour of getNeighbours(line)) {
        const neighbourDistance = getDistance(neighbour);

        if (neighbourDistance > lineDistance) {
          line = neighbour;
          lineDistance = neighbourDistance;
        }
      }
    }
    return 1 - distance / lineDistance;
  }

  const visited = new Uint8Array(pixelCount);
  // The pixels to fill go from the start, the ones that stop it from the end
  const queue = new Int32Array(pixelCount);
  const pixels = new Uint32Array(data.buffer);
  const [fill] = new Uint32Array(Uint8Array.from(color).buffer);
  let head = 0;
  let tail = 1;
  let end = pixelCount;

  queue[0] = start;
  visited[start] = 1;

  // The four sides are written out, as a loop takes twice as long
  while (head < tail) {
    const index = queue[head++];
    const column = index % width;
    const left = index - 1;
    const right = index + 1;
    const up = index - width;
    const down = index + width;

    pixels[index] = fill;

    if (column > 0 && !visited[left]) {
      visited[left] = 1;
      queue[getDistance(left) <= threshold ? tail++ : --end] = left;
    }
    if (column < width - 1 && !visited[right]) {
      visited[right] = 1;
      queue[getDistance(right) <= threshold ? tail++ : --end] = right;
    }
    if (up >= 0 && !visited[up]) {
      visited[up] = 1;
      queue[getDistance(up) <= threshold ? tail++ : --end] = up;
    }
    if (down < pixelCount && !visited[down]) {
      visited[down] = 1;
      queue[getDistance(down) <= threshold ? tail++ : --end] = down;
    }
  }

  let edge = [...queue.subarray(end)];

  for (let depth = 0; depth < EDGE_WIDTH; depth++) {
    edge = edge.flatMap((index) => {
      const part = getUncoveredPart(index);

      if (part === 0) {
        return [];
      }
      const byte = index * 4;
      const opacity = source[byte + 3] / 255;
      const newAlpha = source[byte + 3] + (color[3] - alpha) * part;

      for (let channel = 0; channel < 3; channel++) {
        const value =
          source[byte + channel] * opacity +
          (color[channel] - replaced[channel]) * part;

        data[byte + channel] = (value * 255) / newAlpha;
      }
      data[byte + 3] = newAlpha;

      return getNeighbours(index).filter((neighbour) => {
        const isInside =
          !visited[neighbour] && getDistance(neighbour) > getDistance(index);

        if (isInside) {
          visited[neighbour] = 1;
        }
        return isInside;
      });
    });
  }
  return data;
}
