import { type MinitelText } from '../../../interfaces/MinitelText';
import { ADDRESS, createTextParts } from '../../utils/createTextParts';

const ENTITIES: Record<string, string> = {
  amp: '&',
  gt: '>',
  lt: '<',
  quot: '"',
};

/** Hacker News only formats its texts with paragraphs, links, italics and code. */
export function htmlToText(html: string): MinitelText {
  const { join, keepLink } = createTextParts();
  const text = html
    .replace(/<p>/g, '\n')
    // The text of a long link is cut
    .replace(/<a href="([^"]*)"[^>]*>.*?<\/a>/g, (_, address: string) =>
      keepLink(decodeEntities(address)),
    )
    .replace(/<[^>]+>/g, '');

  return join(
    decodeEntities(text)
      .replace(ADDRESS, (address) => keepLink(address))
      .replace(/\s*\n\s*/g, '\n')
      .trim(),
  );
}

function decodeEntities(html: string): string {
  return html
    .replace(/&#x([\da-f]+);/gi, (_, code: string) =>
      String.fromCodePoint(Number.parseInt(code, 16)),
    )
    .replace(/&(\w+);/g, (entity, name: string) => ENTITIES[name] ?? entity);
}
