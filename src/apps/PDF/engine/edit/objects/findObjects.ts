import { type ObjectId } from '../../../types/PageObject';
import { type PageObjectHandle } from '../../core/handles';
import { findTextCopies } from '../content/findTextCopies';
import { type PageContent } from '../content/PageContent';
import { readPageText } from '../content/readPageText';
import { separateLines } from '../content/separateLines';
import { readTextItems } from './readTextItems';

type FoundObjects = {
  /** Those that the page has to draw for the found ones to be alone, which looks the same. */
  objects: PageObjectHandle[];
  /** In the order of the page. */
  selected: PageObjectHandle[];
};

/** The objects of the file behind some identifiers. */
export function findObjects(
  content: PageContent,
  ids: ObjectId[],
): FoundObjects {
  const text = readPageText(content);
  const wantedIds = new Set(ids);
  const items = readTextItems(content, text).filter(({ id }) =>
    wantedIds.has(id),
  );
  const { objects, parts } = separateLines(
    content,
    text,
    items.flatMap(({ lines }) => lines),
  );
  const textParts = [...parts.values()].flat();

  items.forEach(({ id }) => wantedIds.delete(id));

  const selected = new Set([
    ...textParts.map(({ object }) => object),
    ...findTextCopies(
      content,
      text,
      textParts.map(({ source }) => source),
    ),
  ]);

  for (const object of objects) {
    if (wantedIds.delete(content.getId(object))) {
      selected.add(object);
    }
  }
  if (wantedIds.size > 0) {
    throw new Error('The selection changed in the meantime. Select it again.');
  }
  return {
    objects,
    selected: objects.filter((object) => selected.has(object)),
  };
}
