/** Does in a part of a text what was typed in a copy of this part. Gives the place of the caret too. */
export function repeatTyping(
  text: string,
  { end, start }: { end: number; start: number },
  previous: string,
  next: string,
): { offset: number; text: string } {
  const shortest = Math.min(previous.length, next.length);
  let sameStart = 0;
  let sameEnd = 0;

  while (sameStart < shortest && previous[sameStart] === next[sameStart]) {
    sameStart++;
  }
  while (
    sameEnd < shortest - sameStart &&
    previous.at(-1 - sameEnd) === next.at(-1 - sameEnd)
  ) {
    sameEnd++;
  }
  const typed = next.slice(sameStart, next.length - sameEnd);
  const from = Math.min(start + sameStart, end);
  const to = Math.min(start + previous.length - sameEnd, end);

  return {
    offset: from + typed.length,
    text: text.slice(0, from) + typed + text.slice(to),
  };
}
