/** Where a line of the file ends in the text being typed. */
export type RowEnd = {
  /** The letters around it were deleted. */
  isLost: boolean;
  /** Number of letters before it. */
  offset: number;
};

type LetterChange = {
  /** For each new letter, its index in the text of the file. */
  matches: (number | undefined)[];
  next: string[];
  previous: string[];
};

/** Takes the ends of the lines to a new text, `ownEnds` being the ones in the text of the file. */
export function followRowEnds(
  ends: RowEnd[],
  ownEnds: RowEnd[],
  { matches, next, previous }: LetterChange,
): RowEnd[] {
  const shortest = Math.min(previous.length, next.length);
  let sameEnd = 0;

  // What is typed before a space at the end of a line stays on this line
  while (
    sameEnd < shortest &&
    previous.at(-1 - sameEnd) === next.at(-1 - sameEnd)
  ) {
    sameEnd++;
  }
  const changeEnd = previous.length - sameEnd;
  let changeStart = 0;

  while (
    changeStart < shortest - sameEnd &&
    previous[changeStart] === next[changeStart]
  ) {
    changeStart++;
  }
  let lastOffset = 0;

  return ends.map((end, index) => {
    const { offset } = end;
    const ownOffset = ownEnds[index].offset;
    const foundOffset = end.isLost
      ? matches.findIndex(
          (match, order) =>
            match === ownOffset && matches[order - 1] === ownOffset - 1,
        )
      : -1;
    const isFound = foundOffset !== -1;
    const movedOffset =
      offset <= changeStart
        ? offset
        : Math.max(offset, changeEnd) + next.length - previous.length;

    lastOffset = Math.max(lastOffset, isFound ? foundOffset : movedOffset);

    // No line starts with a space
    while (next[lastOffset] === ' ') {
      lastOffset++;
    }
    return {
      isLost:
        !isFound &&
        (end.isLost || (offset > changeStart && offset < changeEnd)),
      offset: lastOffset,
    };
  });
}
