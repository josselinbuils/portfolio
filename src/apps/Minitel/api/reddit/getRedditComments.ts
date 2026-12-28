import { type Request } from 'express';

import { type MinitelThread } from '../../interfaces/MinitelComment';
import { checkPost } from './utils/checkPost';
import { fetchReddit } from './utils/fetchReddit';
import { formatComments } from './utils/formatComments';
import {
  type RedditApiPost,
  type RedditApiThread,
  type RedditListing,
} from './utils/RedditListing';

export async function getRedditComments(req: Request): Promise<MinitelThread> {
  const id = encodeURIComponent(req.params.id as string);
  const subreddit = encodeURIComponent(req.params.subreddit as string);

  const [posts, comments] = await fetchReddit<
    [RedditListing<RedditApiPost>, RedditApiThread]
  >(`/r/${subreddit}/comments/${id}`, {
    depth: '10',
    limit: '500',
    sort: 'top',
  });

  checkPost(posts);

  return formatComments(comments);
}
