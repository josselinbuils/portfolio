import { type Request } from 'express';

import { HTTP_NOT_FOUND } from '@/platform/api/constants';
import { HttpError } from '@/platform/api/HttpError';

import { type MinitelPost } from '../../interfaces/MinitelPost';
import { fetchItem, fetchItemIds } from './utils/fetchHackerNews';
import { formatPosts } from './utils/formatPosts';

const ITEM_LISTS = new Map([
  ['ask', 'askstories'],
  ['best', 'beststories'],
  ['jobs', 'jobstories'],
  ['new', 'newstories'],
  ['show', 'showstories'],
  ['top', 'topstories'],
]);
const POST_COUNT = 60;

export async function getHackerNewsPosts(req: Request): Promise<MinitelPost[]> {
  const itemList = ITEM_LISTS.get(req.params.list as string);

  if (!itemList) {
    throw new HttpError(HTTP_NOT_FOUND, 'Unknown list');
  }
  const ids = await fetchItemIds(itemList);

  return formatPosts(
    await Promise.all(ids.slice(0, POST_COUNT).map(fetchItem)),
  );
}
