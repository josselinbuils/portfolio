/** Keeps only the site of the links. */
export function shortenLinks(text: string): string {
  return text.replace(/https?:\/\/(?:www\.)?([^\s/)]+)[^\s)]*/g, '$1');
}
