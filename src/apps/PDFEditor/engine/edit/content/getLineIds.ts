import { type ObjectId } from '../../../types/PageObject';
import { type TextLine } from '../../../types/Text';
import { type PageObjectHandle } from '../../core/handles';
import { type PageContent } from './PageContent';
import { type PageText } from './readPageText';

/** A line is known by its first object, and by its rank when several lines start in the same one. */
export function getLineIds(
  content: PageContent,
  { glyphs }: PageText,
): Map<TextLine, ObjectId> {
  const counts = new Map<PageObjectHandle, number>();
  const ids = new Map<TextLine, ObjectId>();

  for (const [line, places] of glyphs) {
    const object = places.find((place) => place !== undefined)?.object;

    if (object) {
      const count = counts.get(object) ?? 0;

      counts.set(object, count + 1);
      ids.set(line, `${content.getId(object)}${count > 0 ? `.${count}` : ''}`);
    }
  }
  return ids;
}
