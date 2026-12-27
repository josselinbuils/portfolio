import { type ObjectId } from '../../../types/PageObject';
import { type TextLine } from '../../../types/Text';
import { getLineIds } from '../content/getLineIds';
import { type PageContent } from '../content/PageContent';
import { type PageText } from '../content/readPageText';
import { readBlockRows } from '../content/textBlocks';

/** A line, or all those of a text added by the app. */
export type TextItem = {
  id: ObjectId;
  lines: TextLine[];
};

export function readTextItems(
  content: PageContent,
  text: PageText,
): TextItem[] {
  const blocks = new Map<number, TextItem>();
  const blockRows = readBlockRows(content);
  const items: TextItem[] = [];

  for (const [line, id] of getLineIds(content, text)) {
    const object = text.glyphs.get(line)?.find(Boolean)?.object;
    const block = object && blockRows.get(object)?.block;
    const item = block === undefined ? undefined : blocks.get(block);

    if (item) {
      item.lines.push(line);
    } else {
      const newItem = { id, lines: [line] };

      items.push(newItem);

      if (block !== undefined) {
        blocks.set(block, newItem);
      }
    }
  }
  return items;
}
