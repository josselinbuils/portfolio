import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { setPageIds } from './setPageIds';

export function removePages({ document }: Engine, ids: PageId[]): void {
  const { pageIds } = document;
  const leftPageIds = pageIds.filter((id) => !ids.includes(id));

  if (leftPageIds.length === 0) {
    throw new Error('A document needs at least one page.');
  }
  if (leftPageIds.length < pageIds.length) {
    setPageIds(document, leftPageIds);
  }
}
