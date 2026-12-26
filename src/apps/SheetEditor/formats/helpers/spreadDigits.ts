import { type FormatToken } from './parseFormat';

/** Shown instead of a digit that the number does not have. */
export const PADDINGS: Record<string, string | undefined> = {
  '0': '0',
  '?': ' ',
};

/** Gives to each placeholder its digits, aligned at the right. The first one takes all the extra ones. */
export function spreadDigits(
  placeholders: readonly FormatToken[],
  digits: string,
  separator = '',
): string[] {
  return placeholders.map(({ text }, index) => {
    const position = placeholders.length - index - 1;
    const end = digits.length - position;
    const ownDigits = digits.slice(
      index ? Math.max(end - 1, 0) : 0,
      Math.max(end, 0),
    );

    const shownDigits = ownDigits || (PADDINGS[text] ?? '');

    return separator
      ? shownDigits.replaceAll(/./g, (digit, digitIndex: number) => {
          const rank = position + shownDigits.length - digitIndex - 1;

          if (!rank || rank % 3) {
            return digit;
          }
          return digit + (digit === ' ' ? ' ' : separator);
        })
      : shownDigits;
  });
}
