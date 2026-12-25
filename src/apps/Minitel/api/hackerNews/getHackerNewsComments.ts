import { type Request } from 'express';

import { HTTP_NOT_FOUND } from '@/platform/api/constants';
import { HttpError } from '@/platform/api/HttpError';

import { type MinitelComment } from '../../interfaces/MinitelComment';
import { fetchCommentTree, fetchItem } from './utils/fetchHackerNews';
import { formatComments } from './utils/formatComments';

const COMMENTS_MAX = 200;

export async function getHackerNewsComments(
  req: Request,
): Promise<MinitelComment[]> {
  const id = Number(req.params.id);

  if (!Number.isInteger(id)) {
    throw new HttpError(HTTP_NOT_FOUND, 'Unknown story');
  }
  const [item, { children }] = await Promise.all([
    fetchItem(id),
    fetchCommentTree(id),
  ]);
  return formatComments(children, item?.kids).slice(0, COMMENTS_MAX);
}
