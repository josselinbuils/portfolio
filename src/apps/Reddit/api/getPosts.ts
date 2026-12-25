import { type Request } from 'express';

import { type RedditFilter } from '../interfaces/RedditFilter';
import { type RedditPost } from '../interfaces/RedditPost';
import { fetchReddit } from './utils/fetchReddit';
import { formatPosts } from './utils/formatPosts';
import { type RedditApiPost, type RedditListing } from './utils/RedditListing';

export async function getPosts(
  req: Request,
  filter: RedditFilter,
): Promise<RedditPost[]> {
  const subreddit = encodeURIComponent(req.params.subreddit as string);

  return formatPosts(
    await fetchReddit<RedditListing<RedditApiPost>>(
      `/r/${subreddit}/${filter}`,
      { limit: '99', ...(filter === 'top' && { t: 'all' }) },
    ),
  );
}
