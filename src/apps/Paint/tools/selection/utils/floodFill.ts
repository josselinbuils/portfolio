/** Returns the mask of the matching pixels connected to the start. */
export function floodFill(
  colorMatch: Uint8Array,
  startX: number,
  startY: number,
  width: number,
  height: number,
): Uint8Array {
  const mask = new Uint8Array(width * height);

  if (
    startX < 0 ||
    startY < 0 ||
    startX >= width ||
    startY >= height ||
    !colorMatch[startY * width + startX]
  ) {
    return mask;
  }

  const queue = new Int32Array(mask.length);
  let head = 0;
  let tail = 0;

  const startIndex = startY * width + startX;
  mask[startIndex] = 1;
  queue[tail++] = startIndex;

  while (head < tail) {
    const index = queue[head++];
    const x = index % width;
    const y = (index - x) / width;

    if (x > 0) {
      const left = index - 1;
      if (!mask[left] && colorMatch[left]) {
        mask[left] = 1;
        queue[tail++] = left;
      }
    }
    if (x < width - 1) {
      const right = index + 1;
      if (!mask[right] && colorMatch[right]) {
        mask[right] = 1;
        queue[tail++] = right;
      }
    }
    if (y > 0) {
      const up = index - width;
      if (!mask[up] && colorMatch[up]) {
        mask[up] = 1;
        queue[tail++] = up;
      }
    }
    if (y < height - 1) {
      const down = index + width;
      if (!mask[down] && colorMatch[down]) {
        mask[down] = 1;
        queue[tail++] = down;
      }
    }
  }

  return mask;
}
