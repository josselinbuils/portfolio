/** Above, the letters in the middle of a change are all considered as new. */
const MAX_COMPARISONS = 10_000_000;

/**
 * For each letter of the new text, the index of the letter that it was in the
 * previous one, or nothing if it was typed.
 */
export function alignLetters(
  previous: string[],
  next: string[],
): (number | undefined)[] {
  const shortest = Math.min(previous.length, next.length);
  let start = 0;
  let end = 0;

  while (start < shortest && previous[start] === next[start]) {
    start++;
  }
  while (
    end < shortest - start &&
    previous.at(-1 - end) === next.at(-1 - end)
  ) {
    end++;
  }
  const middle = alignMiddle(
    previous.slice(start, previous.length - end),
    next.slice(start, next.length - end),
  );

  return next.map((_, index) => {
    if (index < start) {
      return index;
    }
    if (index >= next.length - end) {
      return previous.length - next.length + index;
    }
    const match = middle[index - start];
    return match === undefined ? undefined : match + start;
  });
}

/** Keeps the most letters it can, in the same order. */
function alignMiddle(
  previous: string[],
  next: string[],
): (number | undefined)[] {
  const result = next.map((): number | undefined => undefined);
  const width = next.length + 1;

  if (previous.length * next.length > MAX_COMPARISONS) {
    return result;
  }
  // Letters in common between the ends of the texts, from each pair of indexes
  const counts = new Uint16Array((previous.length + 1) * width);

  for (let row = previous.length - 1; row >= 0; row--) {
    for (let column = next.length - 1; column >= 0; column--) {
      counts[row * width + column] =
        previous[row] === next[column]
          ? counts[(row + 1) * width + column + 1] + 1
          : Math.max(
              counts[(row + 1) * width + column],
              counts[row * width + column + 1],
            );
    }
  }
  for (
    let column = 0, row = 0;
    row < previous.length && column < next.length;
  ) {
    if (previous[row] === next[column]) {
      result[column++] = row++;
    } else if (
      counts[(row + 1) * width + column] >= counts[row * width + column + 1]
    ) {
      row++;
    } else {
      column++;
    }
  }
  return result;
}
