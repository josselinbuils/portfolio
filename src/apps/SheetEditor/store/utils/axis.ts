/** Where the rows or the columns are, in pixels from the first one. */
export type Axis = {
  getIndex: (offset: number) => number;
  getOffset: (index: number) => number;
  getSize: (index: number) => number;
};

/** The sizes are the ones that differ from the default one, 0 if hidden. */
export function createAxis(
  defaultSize: number,
  sizes: readonly (readonly [index: number, size: number])[],
): Axis {
  const sortedSizes = sizes.every(
    ([index], position) => position === 0 || sizes[position - 1][0] < index,
  )
    ? sizes
    : sizes.toSorted(([index], [otherIndex]) => index - otherIndex);
  const indexes = new Int32Array(sortedSizes.length);
  // Offset of each one of them
  const offsets = new Float64Array(sortedSizes.length);
  let gap = 0;

  sortedSizes.forEach(([index, size], position) => {
    indexes[position] = index;
    offsets[position] = index * defaultSize + gap;
    gap += size - defaultSize;
  });

  function getSizeAt(position: number): number {
    return sortedSizes[position][1];
  }

  return {
    getIndex: (offset) => {
      const position = findLast(offsets, offset);

      if (position < 0) {
        return Math.max(Math.floor(offset / defaultSize), 0);
      }
      const rest = offset - offsets[position] - getSizeAt(position);

      return (
        indexes[position] + (rest < 0 ? 0 : 1 + Math.floor(rest / defaultSize))
      );
    },
    getOffset: (index) => {
      const position = findLast(indexes, index - 1);

      return position < 0
        ? index * defaultSize
        : offsets[position] +
            getSizeAt(position) +
            (index - indexes[position] - 1) * defaultSize;
    },
    getSize: (index) => {
      const position = findLast(indexes, index);

      return position >= 0 && indexes[position] === index
        ? getSizeAt(position)
        : defaultSize;
    },
  };
}

/** Position of the last value that is not greater than another, -1 if none. */
function findLast(values: Float64Array | Int32Array, value: number): number {
  let low = 0;
  let high = values.length;

  while (low < high) {
    const middle = (low + high) >> 1;

    if (values[middle] <= value) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low - 1;
}
