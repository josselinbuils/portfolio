import { shortenLinks } from '../../utils/shortenLinks';

const ENTITIES: Record<string, string> = {
  amp: '&',
  gt: '>',
  lt: '<',
  quot: '"',
};

/** Hacker News only formats its texts with paragraphs, links, italics and code. */
export function htmlToText(html: string): string {
  return shortenLinks(
    html
      .replace(/<p>/g, '\n')
      // The text of a long link is cut
      .replace(/<a href="([^"]*)"[^>]*>.*?<\/a>/g, '$1')
      .replace(/<[^>]+>/g, '')
      .replace(/&#x([\da-f]+);/gi, (_, code: string) =>
        String.fromCodePoint(Number.parseInt(code, 16)),
      )
      .replace(/&(\w+);/g, (entity, name: string) => ENTITIES[name] ?? entity),
  )
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}
