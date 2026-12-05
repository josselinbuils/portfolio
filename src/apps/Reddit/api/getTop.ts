import { type Request } from 'express';

import { type RedditPost } from '../interfaces/RedditPost';
import { fetchReddit } from './utils/fetchReddit';
import { formatPosts } from './utils/formatPosts';
import { type RedditApiPost, type RedditListing } from './utils/RedditListing';

export async function getTop(req: Request): Promise<RedditPost[]> {
  const subreddit = encodeURIComponent(req.params.subreddit as string);

  return formatPosts(
    await fetchReddit<RedditListing<RedditApiPost>>(`/r/${subreddit}/top`, {
      t: 'all',
    }),
  );
}
