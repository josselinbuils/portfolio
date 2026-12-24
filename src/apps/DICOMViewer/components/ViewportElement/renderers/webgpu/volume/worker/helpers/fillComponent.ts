/**
 * Replaces the value of the voxels connected to the first one by their faces,
 * and returns these voxels. The queue must be able to hold all of them.
 */
export function fillComponent(
  volume: Uint8Array,
  [width, height, depth]: number[],
  first: number,
  value: number,
  queue: Int32Array,
): Int32Array {
  const oldValue = volume[first];
  const sliceSize = width * height;
  const size = sliceSize * depth;
  let head = 0;
  let tail = 0;

  const visit = (i: number) => {
    if (volume[i] === oldValue) {
      volume[i] = value;
      queue[tail++] = i;
    }
  };
  visit(first);

  while (head < tail) {
    const i = queue[head++];
    const x = i % width;
    const inSlice = i % sliceSize;

    if (x > 0) {
      visit(i - 1);
    }
    if (x < width - 1) {
      visit(i + 1);
    }
    if (inSlice >= width) {
      visit(i - width);
    }
    if (inSlice < sliceSize - width) {
      visit(i + width);
    }
    if (i >= sliceSize) {
      visit(i - sliceSize);
    }
    if (i < size - sliceSize) {
      visit(i + sliceSize);
    }
  }
  return queue.subarray(0, tail);
}
