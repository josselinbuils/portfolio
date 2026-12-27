/** Items one under another, in pixels. */
export type Stack = {
  height: number;
  heights: number[];
  tops: number[];
};

export function createStack(heights: number[], gap: number): Stack {
  const tops: number[] = [];
  let height = gap;

  for (const itemHeight of heights) {
    tops.push(height);
    height += itemHeight + gap;
  }
  return { height, heights, tops };
}

/** Index of the item at a height, or of the one before if it is between two of them. */
export function findItem({ tops }: Stack, y: number): number {
  let first = 0;
  let last = tops.length - 1;

  while (first < last) {
    const middle = Math.ceil((first + last) / 2);

    if (tops[middle] <= y) {
      first = middle;
    } else {
      last = middle - 1;
    }
  }
  return first;
}
