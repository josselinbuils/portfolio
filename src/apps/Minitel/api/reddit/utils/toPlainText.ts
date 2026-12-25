import { shortenLinks } from '../../utils/shortenLinks';

/** Removes the Markdown syntax, and keeps only the site of the links. */
export function toPlainText(markdown: string): string {
  return shortenLinks(
    markdown
      .replace(/&#x200B;|\u200B/g, '')
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1'),
  )
    .replace(/^[ \t]*(?:#{1,6}|>|[*-])[ \t]+/gm, '')
    .replace(/\*\*|__|~~|`/g, '')
    .replace(/\\([^\w\s])/g, '$1')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}
