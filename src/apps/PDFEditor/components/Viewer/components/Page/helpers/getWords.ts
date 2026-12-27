import { type TextLine } from '../../../../../types/Text';

type Word = { text: string; width: number };

/** Each word comes with the space after it, and goes up to the next one. */
export function getWords({ letters }: Pick<TextLine, 'letters'>): Word[] {
  const starts = letters.flatMap((_, index) =>
    index === 0 ||
    (letters[index - 1].text.trim() === '' && letters[index].text.trim() !== '')
      ? [index]
      : [],
  );
  const isFromRight =
    letters.length > 0 && letters[letters.length - 1].start < letters[0].start;

  return starts.map((start, index) => {
    const end = starts.at(index + 1) ?? letters.length;
    const first = letters[start];
    const last = letters[end - 1];
    const next = letters.at(end);

    return {
      text: letters
        .slice(start, end)
        .map(({ text }) => text)
        .join(''),
      width: isFromRight
        ? first.end - (next && end < letters.length ? next.end : last.start)
        : (next && end < letters.length ? next.start : last.end) - first.start,
    };
  });
}
