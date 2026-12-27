/** Written without spaces between the words: each character is taken for one. */
export const UNSPACED_LETTER =
  /[\p{sc=Han}\p{sc=Hira}\p{sc=Kana}\p{sc=Khmr}\p{sc=Laoo}\p{sc=Mymr}\p{sc=Thai}]/u;
const WORD = new RegExp(
  `${UNSPACED_LETTER.source}|(?:(?!${UNSPACED_LETTER.source})[\\p{L}\\p{N}])+`,
  'gu',
);

export function splitWords(text: string): { index: number; word: string }[] {
  return Array.from(text.matchAll(WORD), ({ 0: word, index }) => ({
    index,
    word,
  }));
}
