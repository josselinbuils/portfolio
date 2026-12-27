import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { setPageIds } from './setPageIds';

export function movePages(
  { document }: Engine,
  ids: PageId[],
  index: number,
): void {
  const { pageIds } = document;
  const isMoved = (id: PageId) => ids.includes(id);
  const isLeft = (id: PageId) => !isMoved(id);
  const newPageIds = [
    ...pageIds.slice(0, index).filter(isLeft),
    ...pageIds.filter(isMoved),
    ...pageIds.slice(index).filter(isLeft),
  ];

  if (newPageIds.some((id, newIndex) => id !== pageIds[newIndex])) {
    setPageIds(document, newPageIds);
  }
}
