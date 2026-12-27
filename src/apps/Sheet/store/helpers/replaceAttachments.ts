import { getAddress, parseAddress } from '../../formulas/addresses';
import {
  type CellComment,
  type CellLink,
  type Position,
  type Sheet,
} from '../../types/Workbook';

type Attachments = Pick<Sheet, 'comments' | 'links'>;

/** The notes and links of a sheet once some of its cells are replaced, with the ones that come instead. */
export function replaceAttachments(
  { comments, links }: Attachments,
  isReplaced: (position: Position) => boolean,
  source?: Attachments,
  getPlaces: (position: Position) => readonly Position[] = () => [],
): Attachments {
  function replace<T extends CellComment | CellLink>(
    items: ReadonlyMap<string, T>,
    sourceItems: ReadonlyMap<string, T> = new Map<string, T>(),
  ): Map<string, T> {
    const newItems = new Map(items);

    for (const [address, item] of items) {
      const position = parseAddress(address);

      if (position && isReplaced(position) && !('isLarge' in item)) {
        newItems.delete(address);
      }
    }
    for (const [address, item] of sourceItems) {
      const position = parseAddress(address);

      if (position) {
        for (const place of getPlaces(position)) {
          newItems.set(getAddress(place), item);
        }
      }
    }
    return newItems;
  }

  return {
    comments: replace(comments, source?.comments),
    links: replace(links, source?.links),
  };
}
