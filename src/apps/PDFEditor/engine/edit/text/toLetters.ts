/** Their letters change with the ones around them, or are not written from left to right. */
const SHAPED_SCRIPTS =
  /[\p{Script=Arabic}\p{Script=Bengali}\p{Script=Devanagari}\p{Script=Gujarati}\p{Script=Gurmukhi}\p{Script=Hebrew}\p{Script=Kannada}\p{Script=Khmer}\p{Script=Lao}\p{Script=Malayalam}\p{Script=Mongolian}\p{Script=Myanmar}\p{Script=Nko}\p{Script=Oriya}\p{Script=Sinhala}\p{Script=Syriac}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Thaana}\p{Script=Thai}\p{Script=Tibetan}]/u;

export function checkScript(text: string): void {
  if (SHAPED_SCRIPTS.test(text)) {
    throw new Error(
      'Text in this writing can be moved and deleted, but not changed.',
    );
  }
}

/** The letters of a line, as they can be written in a page. */
export function toLetters(text: string): string[] {
  checkScript(text);
  return Array.from(
    text.normalize('NFC').replaceAll(/[\p{Zl}\p{Zp}\p{Cc}]/gu, ' '),
  );
}
