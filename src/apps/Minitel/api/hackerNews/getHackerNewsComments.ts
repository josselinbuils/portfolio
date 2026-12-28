import { type Request } from 'express';

import { HTTP_NOT_FOUND } from '@/platform/api/constants';
import { HttpError } from '@/platform/api/HttpError';

import { type MinitelThread } from '../../interfaces/MinitelComment';
import { fetchCommentTree, fetchItem } from './utils/fetchHackerNews';
import { formatComments } from './utils/formatComments';
import { limitComments } from './utils/limitComments';

const COMMENTS_MAX = 2000;

export async function getHackerNewsComments(
  req: Request,
): Promise<MinitelThread> {
  const id = Number(req.params.id);

  if (!Number.isInteger(id)) {
    throw new HttpError(HTTP_NOT_FOUND, 'Unknown story');
  }
  const [item, { children }] = await Promise.all([
    fetchItem(id),
    fetchCommentTree(id),
  ]);
  return limitComments(
    formatComments(children, item?.kids),
    COMMENTS_MAX,
    `https://news.ycombinator.com/item?id=${id}`,
  );
}
