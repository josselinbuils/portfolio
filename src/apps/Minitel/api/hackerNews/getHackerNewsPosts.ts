import { type Request } from 'express';

import { HTTP_NOT_FOUND } from '@/platform/api/constants';
import { HttpError } from '@/platform/api/HttpError';

import { type MinitelPost } from '../../interfaces/MinitelPost';
import { getWords } from '../utils/getWords';
import {
  fetchItem,
  fetchItemIds,
  searchStoryIds,
} from './utils/fetchHackerNews';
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
  const ids = await getItemIds(req);

  return formatPosts(
    await Promise.all(ids.slice(0, POST_COUNT).map(fetchItem)),
  );
}

async function getItemIds(req: Request): Promise<number[]> {
  const list = req.params.list as string;

  if (list === 'search') {
    return searchStoryIds(getWords(req), POST_COUNT);
  }
  const itemList = ITEM_LISTS.get(list);

  if (!itemList) {
    throw new HttpError(HTTP_NOT_FOUND, 'Unknown list');
  }
  return fetchItemIds(itemList);
}
