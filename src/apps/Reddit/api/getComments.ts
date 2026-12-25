import { type Request } from 'express';

import { HTTP_NOT_FOUND } from '@/platform/api/constants';
import { HttpError } from '@/platform/api/HttpError';

import { type RedditComment } from '../interfaces/RedditComment';
import { fetchReddit } from './utils/fetchReddit';
import { formatComments } from './utils/formatComments';
import {
  type RedditApiComment,
  type RedditApiPost,
  type RedditListing,
} from './utils/RedditListing';

export async function getComments(req: Request): Promise<RedditComment[]> {
  const id = encodeURIComponent(req.params.id as string);
  const subreddit = encodeURIComponent(req.params.subreddit as string);

  const [posts, comments] = await fetchReddit<
    [RedditListing<RedditApiPost>, RedditListing<RedditApiComment>]
  >(`/r/${subreddit}/comments/${id}`, {
    depth: '3',
    limit: '100',
    sort: 'top',
  });

  if (posts.data.children[0]?.data.over_18) {
    throw new HttpError(HTTP_NOT_FOUND, 'Adult content');
  }
  return formatComments(comments);
}
